(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.STXEvidenceBridge=factory();
})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
var DB_NAME='yozora_investigation_lab_v1',DB_VERSION=2;
function create(options){
 options=options||{};
 var indexedDBApi=options.indexedDB,cryptoApi=options.crypto,repository=options.repository;
 if(!indexedDBApi||typeof indexedDBApi.open!=='function')throw new TypeError('IndexedDB is unavailable.');
 if(!cryptoApi||!cryptoApi.subtle||typeof cryptoApi.subtle.digest!=='function')throw new TypeError('Web Crypto SHA-256 is unavailable.');
 if(!repository||typeof repository.linkInvestigationCapture!=='function')throw new TypeError('STX evidence repository is unavailable.');
 function open(){
  return new Promise(function(resolve,reject){
   var request=indexedDBApi.open(DB_NAME,DB_VERSION);
   request.onsuccess=function(){resolve(request.result);};
   request.onerror=function(){reject(request.error||new Error('Could not open Investigation Lab database.'));};
   request.onupgradeneeded=function(){try{request.transaction.abort();}catch(ignore){}reject(new Error('Investigation Lab database is not initialized. Open Investigation Lab once, then retry.'));};
   request.onblocked=function(){reject(new Error('Investigation Lab database upgrade is blocked by another tab.'));};
  });
 }
 function readAll(db,storeName){
  return new Promise(function(resolve,reject){
   var request;
   try{request=db.transaction(storeName,'readonly').objectStore(storeName).getAll();}
   catch(error){reject(error);return;}
   request.onsuccess=function(){resolve(request.result||[]);};
   request.onerror=function(){reject(request.error||new Error('Could not read '+storeName+'.'));};
  });
 }
 function load(){
  return open().then(function(db){
   return Promise.all(['investigations','captures','parts'].map(function(name){return readAll(db,name);})).then(function(values){
    db.close();return {investigations:values[0],captures:values[1],parts:values[2]};
   },function(error){db.close();throw error;});
  });
 }
 function digest(buffer){
  return cryptoApi.subtle.digest('SHA-256',buffer).then(function(hash){
   return Array.prototype.map.call(new Uint8Array(hash),function(byte){return byte.toString(16).padStart(2,'0');}).join('');
  });
 }
 function link(input){
  input=input||{};
  var capture=(input.captures||[]).filter(function(item){return item.id===input.captureId;})[0];
  if(!capture)return Promise.reject(new Error('Select an existing Investigation Lab capture.'));
  var investigation=(input.investigations||[]).filter(function(item){return item.id===capture.investigationId;})[0];
  if(!investigation)return Promise.reject(new Error('The selected capture investigation is unavailable.'));
  var parts=(input.parts||[]).filter(function(part){return part.captureId===capture.id;}).sort(function(a,b){return a.partNumber-b.partNumber;});
  if(!parts.length)return Promise.reject(new Error('Selected capture has no stored evidence parts.'));
  var expected=Number(capture.expectedPartCount||((parts[0]&&parts[0].totalParts)||0));
  if(!Number.isInteger(expected)||expected<1||parts.length!==expected)return Promise.reject(new Error('Capture is incomplete: expected '+expected+' evidence parts but found '+parts.length+'.'));
  var seen={};
  for(var i=0;i<parts.length;i++){
   var part=parts[i];
   if(!Number.isInteger(part.partNumber)||!Number.isInteger(part.totalParts)||part.totalParts!==expected||part.partNumber<1||part.partNumber>expected||seen[part.partNumber])return Promise.reject(new Error('Capture evidence part numbering is inconsistent.'));
   seen[part.partNumber]=true;
  }
  for(var n=1;n<=expected;n++)if(!seen[n])return Promise.reject(new Error('Capture is incomplete: evidence part '+n+' is missing.'));
  return parts.reduce(function(chain,part){
   return chain.then(function(){
    if(!(part.payload instanceof ArrayBuffer))throw new Error('Evidence part '+part.id+' has no readable ArrayBuffer payload.');
    return digest(part.payload).then(function(actual){
     if(actual!==String(part.digest||'').toLowerCase())throw new Error('SHA-256 mismatch for evidence part '+part.id+'. No link was created.');
    });
   });
  },Promise.resolve()).then(function(){
   return repository.linkInvestigationCapture({workspaceId:input.workspaceId,playlistId:input.playlistId,investigationId:investigation.id,capture:capture,parts:parts});
  });
 }
 return {load:load,link:link};
}
return {databaseName:DB_NAME,databaseVersion:DB_VERSION,create:create};
});
