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
return {run:run};
});
