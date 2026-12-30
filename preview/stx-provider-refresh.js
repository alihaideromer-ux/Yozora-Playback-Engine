(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');module.exports=factory(Contracts);}
else root.STXProviderRefresh=factory(root.STXContracts);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
function arr(value){return Array.isArray(value)?value:[];}
function scopeKey(workspaceId,providerId){return String(workspaceId)+'|'+String(providerId);}
function eventsFor(repository,workspaceId,providerId){
 return repository.listEvents().then(function(events){
  var scoped=arr(events).filter(function(event){return event.workspaceId===workspaceId&&event.providerId===providerId;});
  var completed={};
  scoped.filter(function(event){return event.kind==='provider.knowledge-refresh-completed';}).forEach(function(event){arr(event.payload&&event.payload.sourceEventIds).forEach(function(id){completed[id]=true;});});
  var pending=scoped.filter(function(event){return event.kind==='provider.knowledge-refresh-needed'&&!completed[event.eventId];});
  return {all:scoped,pending:pending};
 });
}
function pipeline(repository,workspaceId,providerId,modules){
 var names=['learning','promotion','testPlan','evidenceCollector','reliability','diagnostics','recovery','knowledge'];
 var chain=Promise.resolve(),results={};
 names.forEach(function(name){chain=chain.then(function(){
  var module=modules[name];if(!module||typeof module.build!=='function')throw new Error('Provider refresh stage unavailable: '+name);
  return module.build(repository,workspaceId,providerId).then(function(result){results[name]=result;return result;});
 });});
 return chain.then(function(){return results;});
}
function runLeased(repository,workspaceId,providerId,modules){
 if(typeof repository.acquireKnowledgeRefreshLease!=='function'||typeof repository.renewKnowledgeRefreshLease!=='function'||typeof repository.releaseKnowledgeRefreshLease!=='function')return Promise.reject(new Error('Persistent cross-tab refresh coordination is unavailable.'));
 var ownerId=Contracts.createId('lease'),lease=null,heartbeat=null,lost=false,ttl=90000;
 return repository.acquireKnowledgeRefreshLease(workspaceId,providerId,ownerId,ttl).then(function(acquired){
  lease=acquired;
  if(!lease.acquired)return {status:'busy',pendingCount:null,leaseExpiresAt:lease.expiresAt,sourceEventIds:[]};
  heartbeat=setInterval(function(){repository.renewKnowledgeRefreshLease(lease,ttl).then(function(ok){if(!ok)lost=true;},function(){lost=true;});},20000);
  return eventsFor(repository,workspaceId,providerId).then(function(state){
   return repository.openWorkspace(workspaceId).then(function(opened){
    var knowledge=arr(opened.records).filter(function(record){return record.kind==='analysis'&&record.data&&record.data.analysisType==='stx-provider-knowledge-v1'&&record.data.providerId===providerId;})[0]||null;
    if(!state.pending.length&&knowledge)return {status:'current',pendingCount:0,knowledge:knowledge,sourceEventIds:[]};
    var sourceEventIds=state.pending.map(function(event){return event.eventId;});
    return pipeline(repository,workspaceId,providerId,modules).then(function(results){
     return repository.renewKnowledgeRefreshLease(lease,ttl).then(function(stillOwner){
      if(!stillOwner||lost)throw new Error('Provider refresh lease was lost before completion; dirty evidence remains pending.');
      var latest=results.knowledge&&((results.knowledge.report&&results.knowledge.report.data)||results.knowledge.data)||null;
      var event=Contracts.createEvent('provider.knowledge-refresh-completed',{
       sourceEventIds:sourceEventIds,knowledgeId:latest&&latest.id||results.knowledge&&results.knowledge.report&&results.knowledge.report.id||null,
       fingerprint:latest&&latest.fingerprint||null,consumedCount:sourceEventIds.length,
       reason:sourceEventIds.length?'dirty-evidence-rebuilt':'initial-knowledge-build'
      },{workspaceId:workspaceId,providerId:providerId,producer:{runtime:'lab',module:'stx-provider-refresh',version:'2'}});
      return repository.appendEvent(event).then(function(){return {status:sourceEventIds.length?'refreshed':'initialized',pendingCount:0,sourceEventIds:sourceEventIds,results:results,knowledge:results.knowledge&&results.knowledge.report||null,completionEvent:event};});
     });
    });
   });
  });
 }).then(function(result){
  if(heartbeat)clearInterval(heartbeat);
  if(!lease||!lease.acquired)return result;
  return repository.releaseKnowledgeRefreshLease(lease).then(function(){return result;});
 },function(error){
  if(heartbeat)clearInterval(heartbeat);
  if(!lease||!lease.acquired)throw error;
  return repository.releaseKnowledgeRefreshLease(lease).then(function(){throw error;},function(){throw error;});
 });
}
function createCoordinator(){
 var locks={};
 function refresh(repository,workspaceId,providerId,modules){
  if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.listEvents!=='function'||typeof repository.appendEvent!=='function')return Promise.reject(new TypeError('A compatible event-enabled STX repository is required.'));
  if(!workspaceId||!providerId)return Promise.reject(new TypeError('Workspace and provider IDs are required.'));
  var key=scopeKey(workspaceId,providerId);if(locks[key])return locks[key];
  locks[key]=runLeased(repository,workspaceId,providerId,modules||{}).then(function(result){delete locks[key];return result;},function(error){delete locks[key];throw error;});
  return locks[key];
 }
 return {refresh:refresh};
}
var defaultCoordinator=createCoordinator();
return {refresh:defaultCoordinator.refresh,createCoordinator:createCoordinator,eventsFor:eventsFor,pipeline:pipeline};
});
