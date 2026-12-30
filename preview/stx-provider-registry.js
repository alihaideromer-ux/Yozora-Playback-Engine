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
 try{if(raw.indexOf('://')!==-1)raw=new URL(raw).hostname;else if(raw.indexOf('.')!==-1)raw=raw.split('/')[0].split(':')[0];}catch(ignore){}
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
 var workspaceId=input.workspaceId,canonicalId=input.canonicalProviderId,duplicateId=input.duplicateProviderId;
 if(!text(workspaceId)||!text(canonicalId)||!text(duplicateId))return Promise.reject(new TypeError('Workspace, canonical provider, and duplicate provider IDs are required.'));
 if(canonicalId===duplicateId)return Promise.reject(new Error('A provider cannot be merged into itself.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=opened.records||[],canonical=records.filter(function(r){return r.kind==='provider'&&r.id===canonicalId;})[0],duplicate=records.filter(function(r){return r.kind==='provider'&&r.id===duplicateId;})[0];
  if(!canonical||canonical.data.workspaceId!==workspaceId)throw new Error('Canonical provider does not belong to the selected workspace.');
  if(!duplicate||duplicate.data.workspaceId!==workspaceId)throw new Error('Duplicate provider does not belong to the selected workspace.');
  if(duplicate.data.identityStatus==='merged'){if(duplicate.data.mergedInto===canonicalId)return {workspace:opened.workspace,canonical:canonical,duplicate:duplicate,alreadyMerged:true};throw new Error('Provider is already merged into another provider.');}
  var timestamp=new Date().toISOString(),nextCanonical=Object.assign({},canonical,{revision:canonical.revision+1,updatedAt:timestamp,data:Object.assign({},canonical.data)});
  var evidence=(nextCanonical.data.evidenceRefs||[]).slice(),seen={};evidence.forEach(function(item){seen[typeof item==='string'?item:item&&item.recordId]=true;});
  (duplicate.data.evidenceRefs||[]).forEach(function(item){var id=typeof item==='string'?item:item&&item.recordId;if(id&&!seen[id]){seen[id]=true;evidence.push(item);}});
  nextCanonical.data.evidenceRefs=evidence;
  nextCanonical.data.sourceIds=Array.from(new Set((nextCanonical.data.sourceIds||[]).concat(duplicate.data.sourceIds||[])));
  var updates=[nextCanonical],movedSources=[];
  records.forEach(function(record){if(record.id===canonicalId||record.id===duplicateId)return;var d=record.data||{};if((record.kind==='source'||record.kind==='playlist')&&d.providerId===duplicateId){var next=Object.assign({},record,{revision:record.revision+1,updatedAt:timestamp,data:Object.assign({},d,{providerId:canonicalId})});updates.push(next);if(record.kind==='source')movedSources.push(record.id);}});
  var nextDuplicate=Object.assign({},duplicate,{revision:duplicate.revision+1,updatedAt:timestamp,data:Object.assign({},duplicate.data,{identityStatus:'merged',mergedInto:canonicalId,mergedAt:timestamp})});updates.push(nextDuplicate);
  var workspace=Object.assign({},opened.workspace,{revision:opened.workspace.revision+1,updatedAt:timestamp,data:Object.assign({},opened.workspace.data)});
  workspace.data.providerIds=(workspace.data.providerIds||[]).filter(function(id){return id!==duplicateId;});updates.push(workspace);
  return repository.saveRecords(updates).then(function(saved){
   return emit(repository,'provider.profiles-merged',{canonicalProviderId:canonicalId,duplicateProviderId:duplicateId,movedSourceIds:movedSources,evidenceCount:evidence.length},workspaceId,canonicalId,null,input.correlationId).then(function(event){return {workspace:saved[saved.length-1],canonical:saved[0],duplicate:saved[saved.length-2],event:event,alreadyMerged:false};});
  });
 });
}
return {normalizeKey:keyOf,normalizeClassification:classificationOf,registerProvider:registerProvider,linkSourceProvider:linkSourceProvider,mergeProviderProfiles:mergeProviderProfiles,classificationFields:Object.keys(FIELDS)};
});
