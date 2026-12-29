(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory(require('../src/stx-contracts'));
else root.STXGuidedWorkflow=factory(root.STXContracts);
})(typeof window!=='undefined'?window:globalThis,function(Contracts){
'use strict';
if(!Contracts)throw new Error('STXContracts must load before the guided workflow.');
function run(repository,seeded){
 if(!repository||typeof repository.saveRecords!=='function'||typeof repository.appendEvent!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 if(!seeded||!seeded.workspace||!seeded.playlist||!seeded.provider||!seeded.analysis||!seeded.finding)return Promise.reject(new TypeError('A complete seeded STX scenario is required.'));
 var w=seeded.workspace,p=seeded.playlist,provider=seeded.provider,scenario=seeded.scenario;
 var mechanism=Contracts.createRecord('mechanism',{workspaceId:w.id,playlistId:p.id,providerId:provider.id,analysisId:seeded.analysis.id,title:scenario.name+' mechanism profile',status:'documented',synthetic:true,summary:scenario.description,observations:{resourceCount:seeded.resources.length,playlistRole:p.data.role,classification:provider.data.classification},evidenceRefs:[seeded.analysis.id]});
 var strategy=Contracts.createRecord('strategy',{workspaceId:w.id,playlistId:p.id,providerId:provider.id,mechanismId:mechanism.id,title:'Investigation strategy · '+provider.data.providerKey,status:'ready',synthetic:true,steps:[
  {id:'inspect',label:'Inspect playlist structure and resource graph',status:'complete'},
  {id:'classify',label:'Review authentication, validity, authorization and delivery',status:'complete'},
  {id:'capture',label:'Capture a fresh provider response and compare resource behavior',status:'next'},
  {id:'probe',label:'Test token/session renewal and request dependencies',status:'queued'},
  {id:'playback',label:'Verify playback, seeking and quality switching',status:'queued'},
  {id:'regression',label:'Run repeatability checks and validate the provider profile',status:'queued'}
 ],evidenceRefs:[seeded.analysis.id,seeded.finding.id]});
 var regression=Contracts.createRecord('regression-test',{workspaceId:w.id,playlistId:p.id,providerId:provider.id,strategyId:strategy.id,mechanismId:mechanism.id,title:'Provider regression · '+provider.data.providerKey,status:'draft',synthetic:true,checks:[
  {id:'manifest-parse',label:'Manifest parses and resources are enumerated',expected:'All declared resources are represented',status:'pass'},
  {id:'classification-evidence',label:'Provider classification is backed by evidence',expected:'No unsupported classification is promoted',status:'pending'},
  {id:'fresh-resolution',label:'Fresh source resolves without stale credentials',expected:'Repeatable source resolution',status:'pending'},
  {id:'delivery',label:'Required headers, cookies or tokens are preserved',expected:'Requests satisfy provider delivery requirements',status:'pending'},
  {id:'playback',label:'Playback and recovery behavior are repeatable',expected:'Playback succeeds across a reload',status:'pending'}
 ],evidenceRefs:[seeded.analysis.id]});
 var records=[mechanism,strategy,regression];
 return repository.saveRecords(records).then(function(saved){
  var event=Contracts.createEvent('investigation.workflow-generated',{scenarioId:scenario.id,mechanismId:mechanism.id,strategyId:strategy.id,regressionTestId:regression.id,synthetic:true},{workspaceId:w.id,playlistId:p.id,providerId:provider.id,producer:{runtime:'lab',module:'stx-guided-workflow',version:'1'}});
  return repository.appendEvent(event).then(function(){return {mechanism:saved[0],strategy:saved[1],regressionTest:saved[2],stages:[
   {id:'discover',label:'Discover',status:'complete',detail:'Scenario and provider identity loaded'},
   {id:'understand',label:'Understand',status:'complete',detail:'Playlist structure and resources parsed'},
   {id:'analyze',label:'Analyze',status:'complete',detail:'Analysis and evidence references created'},
   {id:'normalize',label:'Normalize',status:'complete',detail:'Provider profile linked to source'},
   {id:'diagnose',label:'Diagnose',status:'complete',detail:'Initial finding recorded'},
   {id:'test',label:'Test',status:'next',detail:'Capture live behavior and execute generated checks'},
   {id:'play',label:'Play',status:'queued',detail:'Verify playback, seeking and recovery'},
   {id:'validate',label:'Validate',status:'queued',detail:'Confirm repeatability and evidence-backed classification'},
   {id:'reuse',label:'Reuse',status:'queued',detail:'Promote validated mechanism into reusable provider knowledge'}
  ]};});
 });
}

function runChecks(repository,playlistId){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecords!=='function'||typeof repository.appendEvent!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 if(typeof playlistId!=='string'||!playlistId.trim())return Promise.reject(new TypeError('Select a playlist before running checks.'));
 return repository.listPlaylists().then(function(catalog){
  var selected=catalog.filter(function(item){return item.playlist.id===playlistId;})[0];
  if(!selected)throw new Error('Selected playlist is no longer available.');
  return repository.openWorkspace(selected.workspace.id);
 }).then(function(opened){
  var playlist=opened.playlists.filter(function(item){return item.id===playlistId;})[0];
  var records=opened.records||[],data=playlist.data||{};
  if(!playlist)throw new Error('Selected playlist does not belong to its workspace.');
  var resources=records.filter(function(r){return r.kind==='resource'&&r.data&&r.data.playlistId===playlistId;});
  var analyses=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.playlistId===playlistId;});
  var captures=records.filter(function(r){return r.kind==='capture'&&r.data&&r.data.playlistId===playlistId;});
  var provider=records.filter(function(r){return r.kind==='provider'&&r.id===data.providerId;})[0]||null;
  var sessions=records.filter(function(r){return r.kind==='playback-session'&&r.data&&r.data.playlistId===playlistId;});
  var evidenceParts=records.filter(function(r){return r.kind==='evidence-part'&&r.data&&r.data.playlistId===playlistId;});
  var liveResolutions=records.filter(function(r){return r.kind==='request'&&r.data&&r.data.playlistId===playlistId&&r.data.evidenceType==='provider-source-resolution'&&r.data.ok===true&&r.data.synthetic!==true;});
  var started=sessions.filter(function(r){return (r.data.events||[]).some(function(e){return e.name==='playback-started';});});
  var sought=started.filter(function(r){var names=(r.data.events||[]).map(function(e){return e.name;});return names.indexOf('seeking')!==-1&&names.indexOf('seeked')!==-1;});
  var recovered=sought.filter(function(r){var names=(r.data.events||[]).map(function(e){return e.name;});return names.indexOf('waiting')!==-1&&names.indexOf('canplay')!==-1;});
  var declared=(data.resourceIds||[]),resourceIds=resources.map(function(r){return r.id;});
  var allResourcesPresent=declared.every(function(id){return resourceIds.indexOf(id)!==-1;});
  var checks=[
   {id:'playlist-analysis',label:'Playlist has a completed structural analysis',status:analyses.some(function(r){return r.data.status==='complete'})?'pass':'fail',detail:analyses.length?'Analysis record found':'No analysis is linked to this playlist'},
   {id:'resource-integrity',label:'Declared resources exist in the workspace',status:declared.length&&allResourcesPresent?'pass':declared.length?'fail':'pending',detail:resources.length+' resource record(s) · '+declared.length+' declared'},
   {id:'provider-link',label:'Provider identity is linked to this playlist',status:provider?'pass':'pending',detail:provider?provider.data.providerKey:'No provider linked'},
   {id:'evidence-link',label:'Investigation capture evidence is linked',status:captures.length&&evidenceParts.length?'pass':'pending',detail:captures.length+' capture(s) · '+evidenceParts.length+' immutable evidence reference(s)'},
   {id:'live-resolution',label:'Fresh live source resolution',status:liveResolutions.length?'pass':'pending',detail:liveResolutions.length+' real provider source-resolution record(s) · synthetic fixtures excluded'},
   {id:'playback-session',label:'Actual playback session was recorded',status:started.length?'pass':'pending',detail:started.length+' session(s) reached the browser playing state'},
   {id:'playback-seeking',label:'Seeking completed during playback',status:sought.length?'pass':'pending',detail:sought.length+' session(s) recorded seeking and seeked events'},
   {id:'playback-recovery',label:'Buffer recovery was observed',status:recovered.length?'pass':'pending',detail:recovered.length+' session(s) recorded waiting followed by canplay'}
  ];
  var passed=checks.filter(function(c){return c.status==='pass';}).length,failed=checks.filter(function(c){return c.status==='fail';}).length,pending=checks.filter(function(c){return c.status==='pending';}).length;
  var run=Contracts.createRecord('analysis',{workspaceId:opened.workspace.id,playlistId:playlistId,analysisType:'stx-regression-run',status:failed?'issues':pending?'partial':'complete',synthetic:/^\[TEST\]/i.test(String(opened.workspace.data.title||'')),result:{checks:checks,summary:{passed:passed,failed:failed,pending:pending,total:checks.length},resourceCount:resources.length,analysisCount:analyses.length,captureCount:captures.length,evidencePartCount:evidenceParts.length,liveResolutionCount:liveResolutions.length,playbackSessionCount:sessions.length,providerId:provider&&provider.id||null}});
  var existing=records.filter(function(r){return r.kind==='regression-test'&&r.data&&r.data.playlistId===playlistId;})[0];
  var regression=existing?Object.assign({},existing,{revision:existing.revision+1,updatedAt:new Date().toISOString(),data:Object.assign({},existing.data,{lastRunId:run.id,lastRunAt:run.createdAt,lastRunSummary:run.data.result.summary})}):Contracts.createRecord('regression-test',{workspaceId:opened.workspace.id,playlistId:playlistId,providerId:provider&&provider.id||null,title:'Playlist validation · '+(data.title||playlistId),status:'draft',synthetic:run.data.synthetic,checks:checks,evidenceRefs:analyses.map(function(r){return r.id;})});
  return repository.saveRecords([run,regression]).then(function(){
   var event=Contracts.createEvent('investigation.checks-completed',{runId:run.id,passed:passed,failed:failed,pending:pending,total:checks.length,synthetic:run.data.synthetic},{workspaceId:opened.workspace.id,playlistId:playlistId,providerId:provider&&provider.id||undefined,producer:{runtime:'lab',module:'stx-guided-workflow',version:'1'}});
   return repository.appendEvent(event).then(function(){return {run:run,regressionTest:regression,checks:checks,summary:run.data.result.summary,workspace:opened.workspace,playlist:playlist};});
  });
 });
}
return {run:run,runChecks:runChecks};
});
