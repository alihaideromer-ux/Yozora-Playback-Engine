(function(root,factory){
'use strict';
var api=factory();
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.STXRuntimeBridge=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
function normalize(value){return String(value||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');}
function create(options){
 options=options||{};
 var repository=options.repository,contracts=options.contracts,getContext=options.getContext;
 var lastEventByCorrelation=Object.create(null),seen=Object.create(null);
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.appendEvent!=='function')throw new TypeError('A compatible STX repository is required.');
 if(!contracts||typeof contracts.createEvent!=='function')throw new TypeError('STX contracts are required.');
 if(typeof getContext!=='function')throw new TypeError('A workspace context resolver is required.');
 function record(kind,payload,meta){
  meta=meta||{};payload=payload||{};
  return Promise.resolve(getContext()).then(function(context){
   if(!context||!context.workspaceId||!context.playlistId)return null;
   return repository.openWorkspace(context.workspaceId).then(function(opened){
    var playlist=(opened.playlists||[]).filter(function(item){return item.id===context.playlistId;})[0];
    if(!playlist||playlist.data.workspaceId!==opened.workspace.id)throw new Error('Runtime event rejected: playlist does not belong to selected workspace.');
    var providerKey=String(meta.providerKey||payload.providerKey||payload.provider||''),records=opened.records||[],linkedProviderId=playlist.data.providerId||null;
    if(!linkedProviderId&&playlist.data.sourceId){var linkedSource=records.filter(function(item){return item.kind==='source'&&item.id===playlist.data.sourceId;})[0];linkedProviderId=linkedSource&&linkedSource.data.providerId||null;}
    var provider=linkedProviderId?records.filter(function(item){return item.kind==='provider'&&item.id===linkedProviderId&&item.data&&item.data.workspaceId===opened.workspace.id;})[0]||null:null;
    if(!provider)provider=records.filter(function(item){return item.kind==='provider'&&item.data&&item.data.workspaceId===opened.workspace.id&&normalize(item.data.providerKey)===normalize(providerKey);})[0]||null;
    var correlationId=meta.correlationId||context.correlationId||contracts.createId('cor');
    var dedupeKey=String(meta.dedupeKey||'');
    if(dedupeKey&&seen[dedupeKey])return {duplicate:true,eventId:seen[dedupeKey]};
    var previous=lastEventByCorrelation[correlationId];
    var previousEvent=previous?Promise.resolve(previous):(typeof repository.listEvents==='function'?repository.listEvents().then(function(items){var matches=(items||[]).filter(function(item){return item.correlationId===correlationId;}).sort(function(a,b){return String(b.occurredAt||'').localeCompare(String(a.occurredAt||''));});return matches[0]&&matches[0].eventId||null;}):Promise.resolve(null));
    return previousEvent.then(function(previousId){
    var causationId=meta.causationId||previousId||undefined;
    var event=contracts.createEvent(kind,payload,{
     workspaceId:opened.workspace.id,playlistId:playlist.id,
     providerId:provider&&provider.id||undefined,
     sourceId:playlist.data.sourceId||undefined,
     correlationId:correlationId,causationId:causationId,
     producer:{runtime:'browser',module:meta.module||'yozora-runtime',version:'1'}
    });
    return repository.appendEvent(event).then(function(){
     lastEventByCorrelation[correlationId]=event.eventId;
     if(dedupeKey)seen[dedupeKey]=event.eventId;
     if(typeof options.onEvent==='function')options.onEvent(event);
     return event;
    });
    });
   });
  });
 }
 return {record:record,lastEvent:function(correlationId){return lastEventByCorrelation[correlationId]||null;}};
}
return {create:create,normalize:normalize};
});
