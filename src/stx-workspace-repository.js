(function(root,factory){
'use strict';
var contracts=null;
if(typeof module==='object'&&module.exports){
 contracts=require('./stx-contracts');
 module.exports=factory(contracts);
}else{
 root.STXWorkspaceRepository=factory(root.STXContracts);
}
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
if(!Contracts)throw new Error('STXContracts must be loaded before the workspace repository.');
var DB_NAME='stx_lab_workspace_v1';
var DB_VERSION=2;
function isObject(value){return !!value&&typeof value==='object'&&!Array.isArray(value);}
function isNonEmptyString(value){return typeof value==='string'&&value.trim().length>0;}
function makeError(message){return new Error(message);}
function createIndexedDBDriver(indexedDBApi){
 if(!indexedDBApi||typeof indexedDBApi.open!=='function')throw new TypeError('A compatible IndexedDB implementation is required.');
 var dbPromise=null;
 function open(){
  if(dbPromise)return dbPromise;
  dbPromise=new Promise(function(resolve,reject){
   var request=indexedDBApi.open(DB_NAME,DB_VERSION);
   request.onupgradeneeded=function(){
    var db=request.result;
    if(!db.objectStoreNames.contains('records')){
     var records=db.createObjectStore('records',{keyPath:'id'});
     records.createIndex('kind','kind',{unique:false});
     records.createIndex('workspaceId','data.workspaceId',{unique:false});
    }
    if(!db.objectStoreNames.contains('events')){
     var events=db.createObjectStore('events',{keyPath:'eventId'});
     events.createIndex('correlationId','correlationId',{unique:false});
     events.createIndex('workspaceId','workspaceId',{unique:false});
    }
    if(!db.objectStoreNames.contains('leases'))db.createObjectStore('leases',{keyPath:'leaseKey'});
   };
   request.onsuccess=function(){var db=request.result;db.onversionchange=function(){db.close();dbPromise=null;};resolve(db);};
   request.onerror=function(){dbPromise=null;reject(request.error||makeError('STX workspace database open failed.'));};
   request.onblocked=function(){dbPromise=null;reject(makeError('STX workspace database upgrade is blocked by another open tab.'));};
  });
  return dbPromise;
 }
 function read(storeName,operation){
  return open().then(function(db){
   return new Promise(function(resolve,reject){
    var tx;
    try{tx=db.transaction(storeName,'readonly');}catch(error){reject(error);return;}
    var request;
    try{request=operation(tx.objectStore(storeName));}catch(error){reject(error);return;}
    request.onsuccess=function(){resolve(request.result);};
    request.onerror=function(){reject(request.error||makeError('STX workspace read failed.'));};
    tx.onabort=function(){reject(tx.error||makeError('STX workspace read transaction aborted.'));};
   });
  });
 }
 function write(storeNames,operation){
  return open().then(function(db){
   return new Promise(function(resolve,reject){
    var tx;
    try{tx=db.transaction(storeNames,'readwrite');operation(tx);}catch(error){reject(error);return;}
    tx.oncomplete=function(){resolve();};
    tx.onerror=function(){reject(tx.error||makeError('STX workspace write failed.'));};
    tx.onabort=function(){reject(tx.error||makeError('STX workspace write transaction aborted.'));};
   });
  });
 }
 return {
  get:function(id){return read('records',function(store){return store.get(id);});},
  getAll:function(){return read('records',function(store){return store.getAll();});},
  getEvents:function(){return read('events',function(store){return store.getAll();});},
  putMany:function(records){return write(['records'],function(tx){var store=tx.objectStore('records');records.forEach(function(record){store.put(record);});});},
  appendEvents:function(events){return write(['events'],function(tx){var store=tx.objectStore('events');events.forEach(function(event){store.put(event);});});},
  acquireLease:function(leaseKey,ownerId,now,expiresAt){
   return open().then(function(db){return new Promise(function(resolve,reject){
    var tx=db.transaction(['leases'],'readwrite'),store=tx.objectStore('leases'),request=store.get(leaseKey),result={acquired:false,expired:false,previousOwnerId:null,previousExpiresAt:null};
    request.onsuccess=function(){var current=request.result;
     if(current){result.previousOwnerId=current.ownerId||null;result.previousExpiresAt=current.expiresAt||null;result.expired=Number(current.expiresAt||0)<=now;}
     if(!current||result.expired||current.ownerId===ownerId){store.put({leaseKey:leaseKey,ownerId:ownerId,expiresAt:expiresAt,updatedAt:now});result.acquired=true;}
    };
    request.onerror=function(){try{tx.abort();}catch(ignore){}reject(request.error||makeError('STX lease read failed.'));};
    tx.oncomplete=function(){resolve(result);};
    tx.onerror=function(){reject(tx.error||makeError('STX lease transaction failed.'));};
    tx.onabort=function(){reject(tx.error||makeError('STX lease transaction aborted.'));};
   });});
  },
  releaseLease:function(leaseKey,ownerId){
   return open().then(function(db){return new Promise(function(resolve,reject){
    var tx=db.transaction(['leases'],'readwrite'),store=tx.objectStore('leases'),request=store.get(leaseKey);
    request.onsuccess=function(){var current=request.result;if(current&&current.ownerId===ownerId)store.delete(leaseKey);};
    request.onerror=function(){try{tx.abort();}catch(ignore){}reject(request.error||makeError('STX lease read failed.'));};
    tx.oncomplete=function(){resolve();};
    tx.onerror=function(){reject(tx.error||makeError('STX lease release failed.'));};
    tx.onabort=function(){reject(tx.error||makeError('STX lease release aborted.'));};
   });});
  },
  close:function(){if(!dbPromise)return Promise.resolve();return dbPromise.then(function(db){db.close();dbPromise=null;});}
 };
}
function createRepository(options){
 options=options||{};
 var driver=options.driver||(options.indexedDB?createIndexedDBDriver(options.indexedDB):null);
 if(!driver)throw new TypeError('Provide an IndexedDB implementation or a repository driver.');
 ['get','getAll','putMany','appendEvents','getEvents'].forEach(function(method){
  if(typeof driver[method]!=='function')throw new TypeError('Repository driver is missing '+method+'().');
 });
 function requireValid(record){
  var result=Contracts.validateRecord(record);
  if(!result.valid)throw makeError('Invalid '+(record&&record.kind||'')+' record: '+result.errors.join('; '));
  return record;
 }
 function createWorkspace(input){
  input=input||{};
  var title=String(input.title||'').trim();
  if(!title)return Promise.reject(new TypeError('Workspace title is required.'));
  var timestamp=new Date().toISOString();
  var workspaceId=Contracts.createId('ws');
  var playlistId=Contracts.createId('pl');
  var workspace=Contracts.createRecord('workspace',{
   title:title,
   description:String(input.description||''),
   status:'active',
   primaryPlaylistId:playlistId,
   playlistIds:[playlistId],
   createdFrom:'stx-workspace',
   lastActivityAt:timestamp
  },{id:workspaceId,createdAt:timestamp});
  var playlist=Contracts.createRecord('playlist',{
   workspaceId:workspaceId,
   title:String(input.playlistTitle||'Primary playlist'),
   format:input.format||'unknown',
   role:'primary',
   lifecycle:'empty',
   sourceId:null,
   providerId:null,
   resourceIds:[],
   captureIds:[],
   analysisIds:[],
   findingIds:[],
   createdFrom:'stx-workspace'
  },{id:playlistId,createdAt:timestamp});
  return driver.putMany([workspace,playlist]).then(function(){return {workspace:workspace,playlist:playlist};});
 }
 function listPlaylists(){
  return driver.getAll().then(function(records){
   records=records||[];
   var workspaces={};
   records.forEach(function(record){if(record.kind==='workspace')workspaces[record.id]=record;});
   return records.filter(function(record){return record.kind==='playlist'&&record.data&&workspaces[record.data.workspaceId];}).map(function(playlist){
    var workspace=workspaces[playlist.data.workspaceId];
    return {playlist:playlist,workspace:workspace,workspaceTitle:String(workspace.data.title||'Untitled workspace'),isTest:/^\[TEST\]/i.test(String(workspace.data.title||''))};
   }).sort(function(a,b){
    var aTime=String(a.playlist.updatedAt||a.playlist.createdAt||''),bTime=String(b.playlist.updatedAt||b.playlist.createdAt||'');
    return bTime.localeCompare(aTime);
   });
  });
 }
 function openWorkspace(workspaceId){
  if(!workspaceId) return Promise.reject(new TypeError('Workspace ID is required.'));
  return Promise.all([driver.get(workspaceId),driver.getAll()]).then(function(values){
   var workspace=values[0],records=values[1]||[];
   if(!workspace||workspace.kind!=='workspace')throw makeError('Workspace not found: '+workspaceId);
   var children=records.filter(function(record){return record.id===workspaceId||record.data&&record.data.workspaceId===workspaceId;});
   var playlists=children.filter(function(record){return record.kind==='playlist';});
   return {workspace:workspace,playlists:playlists,records:children};
  });
 }
 function saveRecord(record){
  requireValid(record);
  return driver.get(record.id).then(function(existing){
   if(existing&&existing.kind!==record.kind)throw makeError('Record ID is already used by another record kind.');
   if(existing&&existing.kind==='evidence-part')throw makeError('Evidence Part records are immutable.');
   var next=Object.assign({},record,{
    revision:existing?existing.revision+1:record.revision,
    createdAt:existing?existing.createdAt:record.createdAt,
    updatedAt:new Date().toISOString()
   });
   requireValid(next);
   return driver.putMany([next]).then(function(){return markKnowledgeDirtyForRecord(next).then(function(){return next;});});
  });
 }
 function markKnowledgeDirty(workspaceId,playlistId,providerId,source){
  if(!providerId)return Promise.resolve(null);
  source=source||{};
  return driver.getEvents().then(function(events){
   events=events||[];
   var existing=events.filter(function(event){
    return event.kind==='provider.knowledge-refresh-needed'&&event.providerId===providerId&&event.payload&&
     (source.captureId?event.payload.captureId===source.captureId:event.payload.sourceRecordId===source.sourceRecordId&&event.payload.sourceRevision===source.sourceRevision);
   })[0];
   if(existing)return existing;
   var payload={reason:source.reason||'provider-evidence-changed',message:source.message||'New provider evidence is available; rebuild provider knowledge.'};
   ['captureId','sourceRecordId','sourceRecordKind','sourceRevision'].forEach(function(key){if(source[key]!==undefined&&source[key]!==null)payload[key]=source[key];});
   var event=Contracts.createEvent('provider.knowledge-refresh-needed',payload,{
    workspaceId:workspaceId,playlistId:playlistId,providerId:providerId,
    producer:{runtime:'lab',module:'stx-workspace-repository',version:'1'}
   });
   return driver.appendEvents([event]).then(function(){return event;});
  });
 }
 function markKnowledgeDirtyForRecord(record){
  var d=record&&record.data||{},kind=record&&record.kind;
  var relevant=kind==='request'||kind==='resource'||kind==='playlist'||(kind==='analysis'&&d.analysisType==='stx-provider-regression-session-v1');
  if(!relevant)return Promise.resolve(null);
  var context={workspaceId:d.workspaceId||null,playlistId:d.playlistId||null,providerId:d.providerId||null};
  var lookup=kind==='resource'&&d.requestId?driver.get(d.requestId):Promise.resolve(null);
  return lookup.then(function(request){
   if(request&&request.data){
    context.workspaceId=context.workspaceId||request.data.workspaceId;
    context.playlistId=context.playlistId||request.data.playlistId;
    context.providerId=context.providerId||request.data.providerId;
   }
   var playlistLookup=context.playlistId?driver.get(context.playlistId):Promise.resolve(null);
   return playlistLookup.then(function(playlist){
    if(playlist&&playlist.data){
     context.workspaceId=context.workspaceId||playlist.data.workspaceId;
     context.providerId=context.providerId||playlist.data.providerId;
    }
    if(!context.providerId)return null;
    return markKnowledgeDirty(context.workspaceId,context.playlistId,context.providerId,{
     reason:kind==='analysis'?'provider-regression-result-added':kind==='playlist'?'provider-playlist-changed':'provider-request-evidence-changed',
     message:kind==='analysis'?'A new regression session is available; rebuild provider knowledge.':'Provider request, resource, or playlist evidence changed; rebuild provider knowledge.',
     sourceRecordId:record.id,sourceRecordKind:kind,sourceRevision:record.revision
    });
   });
  });
 }
 function markCaptureKnowledgeDirty(workspaceId,playlistId,providerId,captureId){
  if(!providerId)return Promise.resolve(null);
  return markKnowledgeDirty(workspaceId,playlistId,providerId,{
   reason:'new-investigation-capture-linked',captureId:captureId,
   message:'New capture evidence is available; rebuild provider knowledge.'
  });
 }
 function linkInvestigationCapture(input){
  input=input||{};
  var workspaceId=input.workspaceId,playlistId=input.playlistId,investigationId=input.investigationId;
  var externalCapture=input.capture,externalParts=input.parts;
  if(!isObject(externalCapture)||!Array.isArray(externalParts))return Promise.reject(new TypeError('An existing Investigation Lab capture and its parts array are required.'));
  if(!isNonEmptyString(workspaceId)||!isNonEmptyString(playlistId)||!isNonEmptyString(investigationId))return Promise.reject(new TypeError('Workspace, playlist, and investigation IDs are required.'));
  if(!isNonEmptyString(externalCapture.id))return Promise.reject(new TypeError('External capture ID is required.'));
  var expected=Number(externalCapture.expectedPartCount||((externalParts[0]&&externalParts[0].totalParts)||0));
  if(!Number.isInteger(expected)||expected<1||externalParts.length!==expected)return Promise.reject(new TypeError('Capture is incomplete: expected '+expected+' evidence parts but received '+externalParts.length+'.'));
  var seen={};
  for(var i=0;i<externalParts.length;i++){
   var part=externalParts[i];
   if(!isObject(part)||!isNonEmptyString(part.id)||part.captureId!==externalCapture.id)return Promise.reject(new TypeError('Every evidence part must belong to the selected external capture.'));
   if(!Number.isInteger(part.partNumber)||part.partNumber<1||!Number.isInteger(part.totalParts)||part.totalParts<1||part.partNumber>part.totalParts)return Promise.reject(new TypeError('Evidence part numbering is invalid.'));
   if(seen[part.partNumber])return Promise.reject(new TypeError('Duplicate evidence part number: '+part.partNumber));
   if(part.totalParts!==expected)return Promise.reject(new TypeError('Evidence part totalParts does not match the capture expectedPartCount.'));
   seen[part.partNumber]=true;
   if(!Number.isInteger(part.byteLength)||part.byteLength<0||!/^([a-f0-9]{64})$/i.test(String(part.digest||'')))return Promise.reject(new TypeError('Evidence part byte length or SHA-256 digest is invalid.'));
  }
  for(var number=1;number<=expected;number++)if(!seen[number])return Promise.reject(new TypeError('Capture is incomplete: evidence part '+number+' is missing.'));
  return Promise.all([driver.get(workspaceId),driver.get(playlistId),driver.getAll()]).then(function(values){
   var workspace=values[0],playlist=values[1],records=values[2]||[];
   if(!workspace||workspace.kind!=='workspace')throw makeError('Workspace not found: '+workspaceId);
   if(!playlist||playlist.kind!=='playlist'||playlist.data.workspaceId!==workspaceId)throw makeError('Playlist does not belong to the selected workspace.');
   var prior=records.filter(function(record){return record.kind==='capture'&&record.data&&record.data.workspaceId===workspaceId&&record.data.externalCaptureId===externalCapture.id&&record.data.externalInvestigationId===investigationId;})[0];
   if(prior){
    var linked=records.filter(function(record){return record.kind==='evidence-part'&&record.data&&record.data.captureId===prior.id;});
    if(linked.length!==externalParts.length)throw makeError('Existing capture link has a different evidence-part count; refusing to overwrite it.');
    externalParts.forEach(function(part){
     var match=linked.filter(function(record){return record.data.externalPartId===part.id;})[0];
     if(!match||match.data.digest!==part.digest||match.data.byteLength!==part.byteLength)throw makeError('Existing evidence link does not match source part '+part.id+'; refusing to overwrite it.');
    });
    return markCaptureKnowledgeDirty(workspaceId,playlistId,playlist.data.providerId||null,prior.id).then(function(refreshEvent){return {capture:prior,evidenceParts:linked,alreadyLinked:true,refreshEvent:refreshEvent};});
   }
   var timestamp=new Date().toISOString(),captureId=Contracts.createId('cap');
   var capture=Contracts.createRecord('capture',{
    workspaceId:workspaceId,playlistId:playlistId,externalSystem:'yozora_investigation_lab_v1',
    externalInvestigationId:investigationId,externalCaptureId:externalCapture.id,
    label:String(externalCapture.label||'Investigation capture'),
    track:String(externalCapture.track||''),expectedPartCount:externalCapture.expectedPartCount||externalParts.length,
    state:externalCapture.state||'unknown',evidencePartIds:[],
    evidenceStorage:'external-reference-only'
   },{id:captureId,createdAt:timestamp});
   var evidenceParts=externalParts.map(function(part){
    var id=Contracts.createId('evp');
    capture.data.evidencePartIds.push(id);
    return Contracts.createRecord('evidence-part',{
     workspaceId:workspaceId,playlistId:playlistId,captureId:captureId,
     externalSystem:'yozora_investigation_lab_v1',externalStore:'parts',
     externalCaptureId:externalCapture.id,externalPartId:part.id,
     partNumber:part.partNumber,totalParts:part.totalParts,
     byteLength:part.byteLength,digest:String(part.digest).toLowerCase(),
     mimeType:String(part.mimeType||'application/octet-stream'),
     receivedAt:part.receivedAt||null,
     storage:'external-reference-only'
    },{id:id,createdAt:part.receivedAt||timestamp});
   });
   var nextWorkspace=Object.assign({},workspace,{revision:workspace.revision+1,updatedAt:timestamp,data:Object.assign({},workspace.data)});
   var nextPlaylist=Object.assign({},playlist,{revision:playlist.revision+1,updatedAt:timestamp,data:Object.assign({},playlist.data)});
   nextWorkspace.data.captureIds=(nextWorkspace.data.captureIds||[]).concat([captureId]);
   nextPlaylist.data.captureIds=(nextPlaylist.data.captureIds||[]).concat([captureId]);
   nextPlaylist.data.lifecycle='captured';
   requireValid(nextWorkspace);requireValid(nextPlaylist);requireValid(capture);
   evidenceParts.forEach(requireValid);
   return driver.putMany([nextWorkspace,nextPlaylist,capture].concat(evidenceParts)).then(function(){
    return markCaptureKnowledgeDirty(workspaceId,playlistId,playlist.data.providerId||null,capture.id).then(function(refreshEvent){
     return {capture:capture,evidenceParts:evidenceParts,alreadyLinked:false,refreshEvent:refreshEvent};
    });
   });
  });
 }
 function saveRecords(records){
  if(!Array.isArray(records)||!records.length)return Promise.reject(new TypeError('A non-empty records array is required.'));
  var seen={};
  for(var i=0;i<records.length;i++){
   requireValid(records[i]);
   if(seen[records[i].id])return Promise.reject(makeError('Duplicate record ID in saveRecords batch: '+records[i].id));
   seen[records[i].id]=true;
  }
  return Promise.all(records.map(function(record){return driver.get(record.id);})).then(function(existingRecords){
   var nextRecords=records.map(function(record,index){
    var existing=existingRecords[index];
    if(existing&&existing.kind!==record.kind)throw makeError('Record ID is already used by another record kind.');
    if(existing&&existing.kind==='evidence-part')throw makeError('Evidence Part records are immutable.');
    var next=Object.assign({},record,{
     revision:existing?existing.revision+1:record.revision,
     createdAt:existing?existing.createdAt:record.createdAt,
     updatedAt:new Date().toISOString()
    });
    requireValid(next);
    return next;
   });
   return driver.putMany(nextRecords).then(function(){return nextRecords;});
  });
 }
 function acquireKnowledgeRefreshLease(workspaceId,providerId,ownerId,ttlMs){
  if(typeof driver.acquireLease!=='function')return Promise.reject(makeError('Persistent cross-tab lease storage is unavailable.'));
  var now=Date.now(),key='provider-knowledge|'+workspaceId+'|'+providerId;
  return driver.acquireLease(key,ownerId,now,now+Math.max(10000,Number(ttlMs)||90000)).then(function(result){
   result=typeof result==='boolean'?{acquired:result}:result||{};
   return {acquired:!!result.acquired,expired:!!result.expired,previousOwnerId:result.previousOwnerId||null,previousExpiresAt:result.previousExpiresAt||null,leaseKey:key,ownerId:ownerId,expiresAt:now+Math.max(10000,Number(ttlMs)||90000)};
  });
 }
 function renewKnowledgeRefreshLease(lease,ttlMs){
  if(!lease||typeof driver.acquireLease!=='function')return Promise.resolve(false);
  var now=Date.now(),expiresAt=now+Math.max(10000,Number(ttlMs)||90000);
  return driver.acquireLease(lease.leaseKey,lease.ownerId,now,expiresAt).then(function(result){var acquired=typeof result==='boolean'?result:!!(result&&result.acquired);if(acquired)lease.expiresAt=expiresAt;return acquired;});
 }
 function releaseKnowledgeRefreshLease(lease){
  if(!lease||typeof driver.releaseLease!=='function')return Promise.resolve();
  return driver.releaseLease(lease.leaseKey,lease.ownerId);
 }
 function appendEvent(event){
  var result=Contracts.validateEvent(event);
  if(!result.valid) return Promise.reject(makeError('Invalid event: '+result.errors.join('; ')));
  return driver.appendEvents([event]).then(function(){return event;});
 }
 function listEvents(correlationId){
  return driver.getEvents().then(function(events){
   return (events||[]).filter(function(event){return !correlationId||event.correlationId===correlationId;})
    .sort(function(a,b){return String(a.occurredAt).localeCompare(String(b.occurredAt));});
  });
 }
 return {
  databaseName:DB_NAME,
  databaseVersion:DB_VERSION,
  createWorkspace:createWorkspace,
  openWorkspace:openWorkspace,
  listPlaylists:listPlaylists,
  saveRecord:saveRecord,
  saveRecords:saveRecords,
  linkInvestigationCapture:linkInvestigationCapture,
  appendEvent:appendEvent,
  listEvents:listEvents,
  acquireKnowledgeRefreshLease:acquireKnowledgeRefreshLease,
  renewKnowledgeRefreshLease:renewKnowledgeRefreshLease,
  releaseKnowledgeRefreshLease:releaseKnowledgeRefreshLease,
  close:typeof driver.close==='function'?driver.close:function(){return Promise.resolve();}
 };
}
return {databaseName:DB_NAME,databaseVersion:DB_VERSION,createIndexedDBDriver:createIndexedDBDriver,createRepository:createRepository};
});
