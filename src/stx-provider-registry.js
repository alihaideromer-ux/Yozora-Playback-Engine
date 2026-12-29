(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){Contracts=require('./stx-contracts');module.exports=factory(Contracts);}
else{root.STXProviderRegistry=factory(root.STXContracts);}
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
if(!Contracts)throw new Error('STXContracts must be loaded before the provider registry.');
var FIELDS={
 authMode:['unknown','public','token','cookie','session','mixed'],
 validity:['unknown','persistent','expirable','renewable','one-time'],
 authorization:['unknown','public','signed','session-bound','header-bound'],
 delivery:['unknown','direct','proxy','header-dependent'],
 playlist:['unknown','static','dynamic','encrypted','multi-variant']
};
var CONFIDENCE=['unknown','low','medium','high'];
function object(value){return !!value&&typeof value==='object'&&!Array.isArray(value);}
function text(value){return typeof value==='string'&&value.trim().length>0;}
function keyOf(value){
 var raw=String(value||'').trim().toLowerCase();
 try{if(/^https?:\/\//.test(raw))raw=new URL(raw).hostname.toLowerCase();}catch(ignore){}
 raw=raw.replace(/^www\./,'').replace(/\.$/,'');
 var key=raw.replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64);
 if(!key)throw new TypeError('A providerKey is required.');
 return key;
}
function classificationOf(value){
 value=object(value)?value:{};
 var result={};
 Object.keys(FIELDS).forEach(function(key){
  var item=String(value[key]||'unknown').toLowerCase();
  if(FIELDS[key].indexOf(item)===-1)throw new TypeError('Unsupported provider classification '+key+': '+item);
  result[key]=item;
 });
 return result;
}
function evidenceOf(value){
 var seen={},refs=Array.isArray(value)?value:[];
 return refs.map(function(ref){
  var id=typeof ref==='string'?ref:ref&&ref.recordId;
  if(!text(id))throw new TypeError('Evidence references must contain a recordId.');
  if(seen[id])throw new TypeError('Duplicate evidence reference: '+id);
  seen[id]=true;return id;
 });
}
function requireRepository(repository){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecords!=='function'||typeof repository.appendEvent!=='function')throw new TypeError('A compatible STX workspace repository is required.');
}
function emit(repository,kind,payload,workspaceId,providerId,sourceId,correlationId,causationId){
 var event=Contracts.createEvent(kind,payload,{correlationId:correlationId||Contracts.createId('cor'),causationId:causationId,workspaceId:workspaceId,providerId:providerId,sourceId:sourceId,producer:{runtime:'lab',module:'stx-provider-registry',version:'1'}});
 return repository.appendEvent(event).then(function(){return event;});
}
function registerProvider(repository,input){
 input=input||{};
 try{requireRepository(repository);}catch(error){return Promise.reject(error);}
 if(!text(input.workspaceId)||!text(input.name))return Promise.reject(new TypeError('Workspace ID and provider name are required.'));
 var providerKey,classification,confidence,evidenceRefs;
 try{
  providerKey=keyOf(input.providerKey||input.name);
  classification=classificationOf(input.classification);
  confidence=String(input.confidence||'unknown').toLowerCase();
  if(CONFIDENCE.indexOf(confidence)===-1)throw new TypeError('Unsupported provider confidence: '+confidence);
  evidenceRefs=evidenceOf(input.evidenceRefs);
 }catch(error){return Promise.reject(error);}
 return repository.openWorkspace(input.workspaceId).then(function(opened){
  var records=opened.records||[];
  var evidence=evidenceRefs.map(function(id){
   var record=records.filter(function(item){return item.id===id;})[0];
   if(!record||['analysis','capture','finding','evidence-part'].indexOf(record.kind)===-1)throw new Error('Provider evidence reference is missing or not an evidence record: '+id);
   return {recordId:id,kind:record.kind};
  });
  var prior=records.filter(function(record){return record.kind==='provider'&&record.data&&record.data.providerKey===providerKey;})[0];
  var timestamp=new Date().toISOString();
  var provider=Contracts.createRecord('provider',{
   workspaceId:input.workspaceId,providerKey:providerKey,name:String(input.name).trim(),
   adapterId:text(input.adapterId)?String(input.adapterId).trim():null,
   classification:classification,confidence:confidence,evidenceRefs:evidence,
   sourceIds:prior&&Array.isArray(prior.data.sourceIds)?prior.data.sourceIds.slice():[],
   identityStatus:'identified'
  },{id:prior?prior.id:undefined,createdAt:prior?prior.createdAt:timestamp,updatedAt:timestamp});
  var workspace=Object.assign({},opened.workspace,{revision:opened.workspace.revision+1,updatedAt:timestamp,data:Object.assign({},opened.workspace.data)});
  var ids=(workspace.data.providerIds||[]).slice();
  if(ids.indexOf(provider.id)===-1)ids.push(provider.id);
  workspace.data.providerIds=ids;workspace.data.lastActivityAt=timestamp;
  return repository.saveRecords([workspace,provider]).then(function(saved){
   return emit(repository,prior?'provider.updated':'provider.registered',{providerKey:providerKey,confidence:confidence,evidenceCount:evidence.length},input.workspaceId,provider.id,null,input.correlationId).then(function(event){
    return {workspace:saved[0],provider:saved[1],event:event,created:!prior};
   });
  });
 });
}
function linkSourceProvider(repository,input){
 input=input||{};
 try{requireRepository(repository);}catch(error){return Promise.reject(error);}
 var missing=['workspaceId','playlistId','sourceId','providerId'].filter(function(key){return !text(input[key]);});
 if(missing.length)return Promise.reject(new TypeError(missing[0]+' is required.'));
 var confidence=String(input.confidence||'unknown').toLowerCase();
 if(CONFIDENCE.indexOf(confidence)===-1)return Promise.reject(new TypeError('Unsupported link confidence: '+confidence));
 return repository.openWorkspace(input.workspaceId).then(function(opened){
  var records=opened.records||[];
  var playlist=(opened.playlists||[]).filter(function(item){return item.id===input.playlistId;})[0];
  var source=records.filter(function(item){return item.id===input.sourceId&&item.kind==='source';})[0];
  var provider=records.filter(function(item){return item.id===input.providerId&&item.kind==='provider';})[0];
  if(!playlist)throw new Error('Playlist does not belong to the selected workspace.');
  if(!source||source.data.workspaceId!==input.workspaceId||source.data.playlistId!==input.playlistId)throw new Error('Source does not belong to the selected playlist.');
  if(!provider||provider.data.workspaceId!==input.workspaceId)throw new Error('Provider does not belong to the selected workspace.');
  var timestamp=new Date().toISOString();
  var nextSource=Object.assign({},source,{revision:source.revision+1,updatedAt:timestamp,data:Object.assign({},source.data,{providerId:provider.id,providerLinkConfidence:confidence})});
  var nextPlaylist=Object.assign({},playlist,{revision:playlist.revision+1,updatedAt:timestamp,data:Object.assign({},playlist.data,{providerId:provider.id})});
  var nextProvider=Object.assign({},provider,{revision:provider.revision+1,updatedAt:timestamp,data:Object.assign({},provider.data)});
  var sourceIds=(nextProvider.data.sourceIds||[]).slice();
  if(sourceIds.indexOf(source.id)===-1)sourceIds.push(source.id);
  nextProvider.data.sourceIds=sourceIds;
  var nextWorkspace=Object.assign({},opened.workspace,{revision:opened.workspace.revision+1,updatedAt:timestamp,data:Object.assign({},opened.workspace.data)});
  var providerIds=(nextWorkspace.data.providerIds||[]).slice();
  if(providerIds.indexOf(provider.id)===-1)providerIds.push(provider.id);
  nextWorkspace.data.providerIds=providerIds;nextWorkspace.data.lastActivityAt=timestamp;
  return repository.saveRecords([nextWorkspace,nextPlaylist,nextSource,nextProvider]).then(function(saved){
   return emit(repository,'source.provider-linked',{providerKey:provider.data.providerKey,linkConfidence:confidence},input.workspaceId,provider.id,source.id,input.correlationId,input.causationId).then(function(event){
    return {workspace:saved[0],playlist:saved[1],source:saved[2],provider:saved[3],event:event};
   });
  });
 });
}

function mergeProviderProfiles(repository,input){
 input=input||{};
 try{requireRepository(repository);}catch(error){return Promise.reject(error);}
 if(!text(input.workspaceId)||!text(input.canonicalProviderId)||!text(input.duplicateProviderId))return Promise.reject(new TypeError('Workspace, canonical provider, and duplicate provider IDs are required.'));
 if(input.canonicalProviderId===input.duplicateProviderId)return Promise.reject(new Error('A provider profile cannot be merged into itself.'));
 return repository.openWorkspace(input.workspaceId).then(function(opened){
  var records=opened.records||[];
  var canonical=records.filter(function(r){return r.kind==='provider'&&r.id===input.canonicalProviderId;})[0];
  var duplicate=records.filter(function(r){return r.kind==='provider'&&r.id===input.duplicateProviderId;})[0];
  if(!canonical||!duplicate||canonical.data.workspaceId!==input.workspaceId||duplicate.data.workspaceId!==input.workspaceId)throw new Error('Both provider profiles must belong to the selected workspace.');
  if(duplicate.data.identityStatus==='merged'){
   if(duplicate.data.mergedInto===canonical.id)return {canonical:canonical,duplicate:duplicate,alreadyMerged:true,changedRecords:0};
   throw new Error('The duplicate profile is already merged into another provider.');
  }
  if(canonical.data.identityStatus==='merged')throw new Error('A merged alias cannot be used as the canonical provider.');
  var canonicalKeys=[canonical.data.providerKey].concat(canonical.data.hostAliases||[]).map(function(v){try{return keyOf(v);}catch(ignore){return '';}}).filter(Boolean);
  var duplicateKeys=[duplicate.data.providerKey].concat(duplicate.data.hostAliases||[]).map(function(v){try{return keyOf(v);}catch(ignore){return '';}}).filter(Boolean);
  if(!duplicateKeys.some(function(k){return canonicalKeys.indexOf(k)!==-1;}))throw new Error('Profiles do not share an exact normalized host identity; merge refused.');
  var timestamp=new Date().toISOString(),nextRecords=[],sourceIds=(canonical.data.sourceIds||[]).slice();
  records.forEach(function(record){
   if(record.kind==='provider'||record.kind==='workspace')return;
   var data=record.data||{},changed=false,nextData=Object.assign({},data);
   if(data.providerId===duplicate.id){nextData.providerId=canonical.id;changed=true;}
   if(Array.isArray(data.providerIds)&&data.providerIds.indexOf(duplicate.id)!==-1){
    nextData.providerIds=data.providerIds.filter(function(id){return id!==duplicate.id;});
    if(nextData.providerIds.indexOf(canonical.id)===-1)nextData.providerIds.push(canonical.id);
    changed=true;
   }
   if(changed){nextRecords.push(Object.assign({},record,{data:nextData}));if(record.kind==='source'&&sourceIds.indexOf(record.id)===-1)sourceIds.push(record.id);}
  });
  (duplicate.data.sourceIds||[]).forEach(function(id){if(sourceIds.indexOf(id)===-1)sourceIds.push(id);});
  var evidenceRefs=(canonical.data.evidenceRefs||[]).slice();(duplicate.data.evidenceRefs||[]).forEach(function(ref){var id=typeof ref==='string'?ref:ref&&ref.recordId;if(id&&!evidenceRefs.some(function(existing){return (typeof existing==='string'?existing:existing&&existing.recordId)===id;}))evidenceRefs.push(ref);});
  var nextCanonical=Object.assign({},canonical,{data:Object.assign({},canonical.data,{sourceIds:sourceIds,evidenceRefs:evidenceRefs,hostAliases:Array.from(new Set((canonical.data.hostAliases||[]).concat(duplicate.data.hostAliases||[],[duplicate.data.providerKey]).filter(Boolean)))})});
  var nextDuplicate=Object.assign({},duplicate,{data:Object.assign({},duplicate.data,{identityStatus:'merged',mergedInto:canonical.id,aliasOf:canonical.id,mergedAt:timestamp})});
  var workspace=Object.assign({},opened.workspace,{data:Object.assign({},opened.workspace.data)});
  workspace.data.providerIds=(workspace.data.providerIds||[]).filter(function(id){return id!==duplicate.id;});
  if(workspace.data.providerIds.indexOf(canonical.id)===-1)workspace.data.providerIds.push(canonical.id);
  nextRecords.push(nextCanonical,nextDuplicate,workspace);
  return repository.saveRecords(nextRecords).then(function(saved){
   return emit(repository,'provider.identity-merged',{canonicalProviderId:canonical.id,duplicateProviderId:duplicate.id,changedRecordCount:nextRecords.length-3},input.workspaceId,canonical.id,null,input.correlationId).then(function(event){
    return {canonical:saved[saved.length-3],duplicate:saved[saved.length-2],event:event,alreadyMerged:false,changedRecords:nextRecords.length-3};
   });
  });
 });
}
return {normalizeKey:keyOf,normalizeClassification:classificationOf,registerProvider:registerProvider,linkSourceProvider:linkSourceProvider,mergeProviderProfiles:mergeProviderProfiles,classificationFields:Object.keys(FIELDS)};
});
