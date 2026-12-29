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
var DB_VERSION=1;
function isObject(value){return !!value&&typeof value==='object'&&!Array.isArray(value);}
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
   };
   request.onsuccess=function(){resolve(request.result);};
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
   return driver.putMany([next]).then(function(){return next;});
  });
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
  saveRecord:saveRecord,
  appendEvent:appendEvent,
  listEvents:listEvents,
  close:typeof driver.close==='function'?driver.close:function(){return Promise.resolve();}
 };
}
return {databaseName:DB_NAME,databaseVersion:DB_VERSION,createIndexedDBDriver:createIndexedDBDriver,createRepository:createRepository};
});
