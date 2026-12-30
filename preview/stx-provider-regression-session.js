(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');module.exports=factory(Contracts);}
else root.STXProviderRegressionSession=factory(root.STXContracts);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
var CHECKS=['fresh-resolution','auth-context','playlist-retrieval','media-delivery','subtitle-delivery','playback-resilience'];
function buildSteps(plan){
 var checks=arr(plan&&plan.data&&plan.data.checks||plan&&plan.checks);
 return CHECKS.map(function(id){var check=checks.filter(function(c){return c.id===id;})[0]||{};return {checkId:id,title:check.title||id,status:'not-started',attemptedAt:null,evidenceRefs:[],result:'No attempt recorded'};});
}
function start(repository,workspaceId,providerId){
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),candidate=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-adapter-candidate-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));})[0];
  var plan=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-regression-plan-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));})[0];
  if(!candidate||!plan)return {status:'needs-plan',message:'A provider candidate and regression plan are required.'};
  var blueprint=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-blueprint-v1'&&r.id===candidate.data.blueprintId;})[0];
  if(!blueprint||!blueprint.data.playlistId)return {status:'needs-blueprint',message:'A playlist-scoped provider blueprint is required.'};
  var timestamp=new Date().toISOString(),data={analysisType:'stx-provider-regression-session-v1',sessionVersion:1,workspaceId:workspaceId,providerId:providerId,candidateId:candidate.id,planId:plan.id,blueprintId:blueprint.id,playlistId:blueprint.data.playlistId,status:'in-progress',startedAt:timestamp,updatedAt:timestamp,steps:buildSteps(plan),summary:{total:CHECKS.length,attempted:0,passed:0,failed:0,needsEvidence:CHECKS.length,notApplicable:0},safety:{automaticNetworkRequests:false,adapterActivation:false,manualAttemptIsNotPass:true}};
  data.fingerprint=JSON.stringify([data.candidateId,data.planId,data.playlistId,data.startedAt]);
  var session=Contracts.createRecord('analysis',data);
  return repository.saveRecord(session).then(function(saved){var event=Contracts.createEvent('provider.regression-session-started',{sessionId:saved.id,candidateId:candidate.id,planId:plan.id,playlistId:data.playlistId},{workspaceId:workspaceId,providerId:providerId,producer:{runtime:'lab',module:'stx-provider-regression-session',version:'1'}});return repository.appendEvent(event).then(function(){return {status:'started',session:saved};});});
 });
}
function sync(repository,workspaceId,sessionId){
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),session=records.filter(function(r){return r.kind==='analysis'&&r.id===sessionId&&r.data&&r.data.analysisType==='stx-provider-regression-session-v1';})[0];
  if(!session)return {status:'not-found'};
  var plan=records.filter(function(r){return r.kind==='analysis'&&r.id===session.data.planId;})[0];
  var checks=arr(plan&&plan.data&&plan.data.checks),steps=session.data.steps.map(function(step){
   var check=checks.filter(function(c){return c.id===step.checkId;})[0],status=check&&check.status;
   if(status==='passed'||status==='failed'||status==='not-applicable')return Object.assign({},step,{status:status,evidenceRefs:arr(check.evidenceRefs),result:status==='passed'?'Evidence requirements matched':status==='failed'?'Explicit failure evidence recorded':'Check does not apply to this provider',verifiedAt:new Date().toISOString()});
   if(status==='needs-evidence')return Object.assign({},step,{status:step.status==='not-started'?'not-started':'attempted-needs-evidence',evidenceRefs:arr(check.evidenceRefs),result:'Attempted or observed; required proof is still missing'});
   return step;
  });
  var summary={total:steps.length,attempted:steps.filter(function(s){return s.status!=='not-started';}).length,passed:steps.filter(function(s){return s.status==='passed';}).length,failed:steps.filter(function(s){return s.status==='failed';}).length,needsEvidence:steps.filter(function(s){return ['not-started','attempted-needs-evidence'].indexOf(s.status)!==-1;}).length,notApplicable:steps.filter(function(s){return s.status==='not-applicable';}).length};
  var terminal=summary.needsEvidence===0;
  var data=Object.assign({},session.data,{steps:steps,summary:summary,status:terminal?(summary.failed?'validation-failed':'evidence-complete'):'in-progress',updatedAt:new Date().toISOString()});
  var fp=JSON.stringify({status:data.status,steps:steps.map(function(s){return [s.checkId,s.status,s.evidenceRefs];})});
  if(session.data.syncFingerprint===fp)return {status:'unchanged',session:session};
  data.syncFingerprint=fp;
  var next=Contracts.createRecord('analysis',data,{id:session.id,createdAt:session.createdAt});
  return repository.saveRecord(next).then(function(saved){var event=Contracts.createEvent('provider.regression-session-updated',{sessionId:saved.id,status:data.status,summary:summary},{workspaceId:workspaceId,providerId:data.providerId,producer:{runtime:'lab',module:'stx-provider-regression-session',version:'1'}});return repository.appendEvent(event).then(function(){return {status:'updated',session:saved};});});
 });
}
function attempt(repository,workspaceId,sessionId,checkId){return repository.openWorkspace(workspaceId).then(function(opened){var session=arr(opened.records).filter(function(r){return r.kind==='analysis'&&r.id===sessionId&&r.data&&r.data.analysisType==='stx-provider-regression-session-v1';})[0];if(!session)throw new Error('Regression session not found.');var steps=session.data.steps.map(function(step){if(step.checkId!==checkId)return step;if(step.status==='passed'||step.status==='failed'||step.status==='not-applicable')return step;return Object.assign({},step,{status:'attempted-needs-evidence',attemptedAt:new Date().toISOString(),result:'Attempt marked by operator; evidence is still required.'});});var data=Object.assign({},session.data,{steps:steps,updatedAt:new Date().toISOString()});var next=Contracts.createRecord('analysis',data,{id:session.id,createdAt:session.createdAt});return repository.saveRecord(next).then(function(saved){var event=Contracts.createEvent('provider.regression-step-attempted',{sessionId:sessionId,checkId:checkId},{workspaceId:workspaceId,providerId:data.providerId,producer:{runtime:'lab',module:'stx-provider-regression-session',version:'1'}});return repository.appendEvent(event).then(function(){return {status:'attempted',session:saved};});});});}
return {start:start,sync:sync,attempt:attempt,buildSteps:buildSteps};
});
