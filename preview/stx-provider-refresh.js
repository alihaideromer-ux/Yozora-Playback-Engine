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
  return module.build(repository,workspaceId,providerId).then(function(result){results[name]=result;return result;},function(error){var failure=error&&typeof error==='object'?error:new Error(String(error||'Unknown provider refresh stage failure.'));if(!failure.refreshStage)failure.refreshStage=name;throw failure;});
 });});
 return chain.then(function(){return results;});
}
function appendLifecycle(repository,kind,payload,workspaceId,providerId,attemptId){
 var event=Contracts.createEvent(kind,payload,{workspaceId:workspaceId,providerId:providerId,correlationId:attemptId,producer:{runtime:'lab',module:'stx-provider-refresh',version:'3'}});
 return repository.appendEvent(event);
}
function runLeased(repository,workspaceId,providerId,modules){
 if(typeof repository.acquireKnowledgeRefreshLease!=='function'||typeof repository.renewKnowledgeRefreshLease!=='function'||typeof repository.releaseKnowledgeRefreshLease!=='function')return Promise.reject(new Error('Persistent cross-tab refresh coordination is unavailable.'));
 var ownerId=Contracts.createId('lease'),lease=null,heartbeat=null,lost=false,ttl=90000,attemptId=Contracts.createId('attempt'),startedEvent=null;
 return repository.acquireKnowledgeRefreshLease(workspaceId,providerId,ownerId,ttl).then(function(acquired){
  lease=acquired;
  if(!lease.acquired)return {status:'busy',pendingCount:null,leaseExpiresAt:lease.expiresAt,sourceEventIds:[]};
  heartbeat=setInterval(function(){repository.renewKnowledgeRefreshLease(lease,ttl).then(function(ok){if(!ok)lost=true;},function(){lost=true;});},20000);
  return eventsFor(repository,workspaceId,providerId).then(function(state){
   var starts=state.all.filter(function(e){return e.kind==='provider.knowledge-refresh-started';});
   var finished={};
   state.all.filter(function(e){return e.kind==='provider.knowledge-refresh-completed'||e.kind==='provider.knowledge-refresh-failed';}).forEach(function(e){if(e.payload&&e.payload.attemptId)finished[e.payload.attemptId]=true;});
   var abandoned=starts.filter(function(e){return e.payload&&e.payload.attemptId&&!finished[e.payload.attemptId];}).sort(function(a,b){return String(b.occurredAt).localeCompare(String(a.occurredAt));})[0]||null;
   var attemptNumber=starts.length+1;
   var recoveryPromise=Promise.resolve(null);
   if(lease.expired){
    recoveryPromise=appendLifecycle(repository,'provider.knowledge-refresh-recovered',{
     attemptId:attemptId,abandonedAttemptId:abandoned&&abandoned.payload.attemptId||null,
     previousOwnerId:lease.previousOwnerId,previousExpiresAt:lease.previousExpiresAt,
     recoveryReason:'expired-refresh-lease',message:'An expired provider refresh lease was reclaimed. Pending evidence will be checked again.'
    },workspaceId,providerId,attemptId);
   }
   return recoveryPromise.then(function(){
    var sourceEventIds=state.pending.map(function(event){return event.eventId;});
    var latestStart=starts.slice().sort(function(a,b){return String(b.occurredAt).localeCompare(String(a.occurredAt));})[0]||null;
    var latestFailed=latestStart&&state.all.some(function(e){return e.kind==='provider.knowledge-refresh-failed'&&e.payload&&e.payload.attemptId===latestStart.payload.attemptId;});
    var retry=!!(latestFailed||abandoned);
    var retryPromise=retry?appendLifecycle(repository,'provider.knowledge-refresh-retried',{
     attemptId:attemptId,attemptNumber:attemptNumber,previousAttemptId:abandoned&&abandoned.payload.attemptId||null,
     reason:lease.expired?'expired-lease-recovered':'previous-attempt-incomplete-or-failed',
     pendingEventCount:sourceEventIds.length
    },workspaceId,providerId,attemptId):Promise.resolve(null);
    return retryPromise.then(function(){
     return appendLifecycle(repository,'provider.knowledge-refresh-started',{
      attemptId:attemptId,attemptNumber:attemptNumber,pendingEventCount:sourceEventIds.length,
      sourceEventIds:sourceEventIds,startedAt:new Date().toISOString(),recoveredLease:!!lease.expired
     },workspaceId,providerId,attemptId).then(function(event){startedEvent=event;});
    }).then(function(){
     return repository.openWorkspace(workspaceId).then(function(opened){
      var knowledge=arr(opened.records).filter(function(record){return record.kind==='analysis'&&record.data&&record.data.analysisType==='stx-provider-knowledge-v1'&&record.data.providerId===providerId;})[0]||null;
      if(!sourceEventIds.length&&knowledge){
       var noWorkEvent=Contracts.createEvent('provider.knowledge-refresh-completed',{attemptId:attemptId,attemptNumber:attemptNumber,sourceEventIds:[],knowledgeId:knowledge.id,fingerprint:knowledge.data&&knowledge.data.fingerprint||null,consumedCount:0,reason:'no-pending-evidence'},{workspaceId:workspaceId,providerId:providerId,correlationId:attemptId,producer:{runtime:'lab',module:'stx-provider-refresh',version:'3'}});
       return repository.appendEvent(noWorkEvent).then(function(){return {status:'current',pendingCount:0,knowledge:knowledge,sourceEventIds:[],attemptId:attemptId,attemptNumber:attemptNumber};});
      }
      return pipeline(repository,workspaceId,providerId,modules).then(function(results){
       return repository.renewKnowledgeRefreshLease(lease,ttl).then(function(stillOwner){
        if(!stillOwner||lost){var leaseError=new Error('Provider refresh lease was lost before completion; dirty evidence remains pending.');leaseError.refreshStage='lease-verification';throw leaseError;}
        var latest=results.knowledge&&((results.knowledge.report&&results.knowledge.report.data)||results.knowledge.data)||null;
        var event=Contracts.createEvent('provider.knowledge-refresh-completed',{
         attemptId:attemptId,attemptNumber:attemptNumber,sourceEventIds:sourceEventIds,
         knowledgeId:latest&&latest.id||results.knowledge&&results.knowledge.report&&results.knowledge.report.id||null,
         fingerprint:latest&&latest.fingerprint||null,consumedCount:sourceEventIds.length,
         reason:sourceEventIds.length?'dirty-evidence-rebuilt':'initial-knowledge-build'
        },{workspaceId:workspaceId,providerId:providerId,correlationId:attemptId,producer:{runtime:'lab',module:'stx-provider-refresh',version:'3'}});
        return repository.appendEvent(event).then(function(){return {status:sourceEventIds.length?'refreshed':'initialized',pendingCount:0,sourceEventIds:sourceEventIds,results:results,knowledge:results.knowledge&&results.knowledge.report||null,completionEvent:event,attemptId:attemptId,attemptNumber:attemptNumber,recoveredLease:!!lease.expired};});
       });
      });
     });
    }).catch(function(error){
     var failure=appendLifecycle(repository,'provider.knowledge-refresh-failed',{
      attemptId:attemptId,attemptNumber:attemptNumber,failedStage:error&&error.refreshStage||'unknown',
      pendingEventCount:sourceEventIds.length,sourceEventIds:sourceEventIds,
      message:'Knowledge refresh failed. Dirty evidence remains pending and can be retried.'
     },workspaceId,providerId,attemptId);
     return failure.then(function(){throw error;},function(){throw error;});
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
