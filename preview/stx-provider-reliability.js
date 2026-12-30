(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');module.exports=factory(Contracts);}
else root.STXProviderReliability=factory(root.STXContracts);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function unique(v){var seen={};return arr(v).filter(function(x){if(!x||seen[x])return false;seen[x]=true;return true;});}
function timestamp(session){return String(session&&session.data&&(session.data.startedAt||session.data.updatedAt)||session&&session.createdAt||'');}
function latestByPlaylist(sessions){
 var map={};
 arr(sessions).forEach(function(session){
  var playlistId=session.data&&session.data.playlistId;
  if(!playlistId)return;
  if(!map[playlistId]||timestamp(session)>timestamp(map[playlistId]))map[playlistId]=session;
 });
 return Object.keys(map).map(function(id){return map[id];});
}
function derive(records,provider,learning){
 records=arr(records);
 if(!provider||provider.kind!=='provider')throw new TypeError('A provider record is required.');
 learning=learning&&learning.data||learning||{};
 var sessions=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-regression-session-v1'&&r.data.providerId===provider.id;});
 var latest=latestByPlaylist(sessions),passed=0,failed=0,notApplicable=0,applicable=0,verified=0,attempted=0,refs=[];
 latest.forEach(function(session){
  arr(session.data.steps).forEach(function(step){
   if(step.status==='not-applicable'){notApplicable++;return;}
   applicable++;
   if(step.status==='passed'||step.status==='failed'){
    if(!arr(step.evidenceRefs).length)return;
    verified++;attempted++;
    if(step.status==='passed')passed++;else failed++;
    refs=refs.concat(arr(step.evidenceRefs));
   }else if(step.status==='attempted-needs-evidence')attempted++;
  });
 });
 var coverage=applicable+notApplicable?verified/(applicable+notApplicable):0;
 var passRate=verified?passed/verified:null;
 var statusCounts=learning.statusCounts||{},knownRequests=0,successfulRequests=0,authFailures=0,serverErrors=0;
 Object.keys(statusCounts).forEach(function(code){var count=Number(statusCounts[code])||0,status=Number(code);knownRequests+=count;if(status>=200&&status<300)successfulRequests+=count;if(status===401||status===403)authFailures+=count;if(status>=500)serverErrors+=count;});
 var requestSuccessRate=knownRequests?successfulRequests/knownRequests:null;
 var weighted=0,weight=0;
 if(passRate!==null){weighted+=passRate*.7;weight+=.7;}
 if(applicable+notApplicable>0){weighted+=coverage*.2;weight+=.2;}
 if(requestSuccessRate!==null){weighted+=requestSuccessRate*.1;weight+=.1;}
 var score=weight?Math.round(weighted/weight*100):null;
 var playlistCount=latest.length,confidence=verified>=12&&playlistCount>=3&&Number(learning.captureCount||0)>=3?'high':verified>=6&&playlistCount>=2?'medium':'low';
 var rating=score===null?'insufficient-evidence':score>=90?'reliable':score>=75?'developing':'unstable';
 var label=rating==='reliable'&&confidence==='low'?'promising · limited evidence':rating==='reliable'?'reliable':rating==='developing'?'developing':rating==='unstable'?'unstable':'insufficient evidence';
 var reports=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-regression-report-v1'&&r.data.providerId===provider.id;});
 var regressions=0,recoveries=0;
 reports.forEach(function(report){arr(report.data.findings).forEach(function(f){if(f.change==='regressed'||f.change==='new-failure')regressions++;if(f.change==='recovered')recoveries++;});});
 var patterns=arr(learning.patterns),hosts=unique(patterns.map(function(p){return p.host;})),repeatable=patterns.filter(function(p){return Number(p.captureCount)>1;}).length;
 var result={
  reliabilityVersion:1,providerId:provider.id,providerKey:provider.data.providerKey||null,
  rating:rating,label:label,confidence:confidence,score:score,
  metrics:{latestPlaylistSessions:playlistCount,totalSessions:sessions.length,passed:passed,failed:failed,verifiedChecks:verified,attemptedChecks:attempted,notApplicable:notApplicable,validationCoverage:applicable+notApplicable?Math.round(coverage*100):null,verifiedPassRate:passRate===null?null:Math.round(passRate*100),requestSuccessRate:requestSuccessRate===null?null:Math.round(requestSuccessRate*100),knownStatusRequests:knownRequests,observedRequests:Number(learning.requestCount)||0,captures:Number(learning.captureCount)||0,episodes:Number(learning.episodeCount)||0,endpointPatterns:patterns.length,observedHosts:hosts.length,repeatablePatterns:repeatable,authFailures:authFailures,serverErrors:serverErrors,regressionSignals:regressions,recoverySignals:recoveries},
  playlistScopes:latest.map(function(s){var steps=arr(s.data.steps),done=steps.filter(function(x){return (x.status==='passed'||x.status==='failed')&&arr(x.evidenceRefs).length;});return {playlistId:s.data.playlistId,sessionId:s.id,status:s.data.status,startedAt:timestamp(s),passed:done.filter(function(x){return x.status==='passed';}).length,failed:done.filter(function(x){return x.status==='failed';}).length,verifiedChecks:done.length};}),
  evidenceRefs:unique(refs.concat(arr(learning.evidenceRefs))),generatedAt:new Date().toISOString(),
  interpretation:'Score reflects evidence-backed validation outcomes, coverage and observed HTTP success. It is not a guarantee of future availability. Only the newest session per playlist contributes to the current score; historical regression signals remain visible separately.',
  safety:{networkRequestsIssued:false,adapterActivated:false,rawEvidenceModified:false}
 };
 result.fingerprint=JSON.stringify({rating:result.rating,confidence:result.confidence,score:result.score,metrics:result.metrics,playlistScopes:result.playlistScopes,evidenceRefs:result.evidenceRefs});
 return result;
}
function build(repository,workspaceId,providerId){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecord!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),provider=records.filter(function(r){return r.kind==='provider'&&r.id===providerId;})[0];
  if(!provider)throw new Error('Provider profile not found.');
  var learning=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-learning-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));})[0]||null;
  var data=derive(records,provider,learning&&learning.data||{});
  data.workspaceId=workspaceId;data.analysisType='stx-provider-reliability-v1';
  var prior=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType===data.analysisType&&r.data.providerId===providerId;})[0]||null;
  if(prior&&prior.data.fingerprint===data.fingerprint)return {status:'unchanged',provider:provider,report:prior,data:prior.data};
  var record=Contracts.createRecord('analysis',data,{id:prior&&prior.id,createdAt:prior&&prior.createdAt});
  return repository.saveRecord(record).then(function(saved){
   if(typeof repository.appendEvent!=='function')return {status:prior?'updated':'built',provider:provider,report:saved,data:saved.data};
   var event=Contracts.createEvent('provider.reliability-updated',{reliabilityId:saved.id,rating:data.rating,score:data.score,confidence:data.confidence,fingerprint:data.fingerprint},{workspaceId:workspaceId,providerId:providerId,producer:{runtime:'lab',module:'stx-provider-reliability',version:'1'}});
   return repository.appendEvent(event).then(function(){return {status:prior?'updated':'built',provider:provider,report:saved,data:saved.data};});
  });
 });
}
return {derive:derive,build:build,latestByPlaylist:latestByPlaylist};
});
