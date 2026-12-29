'use strict';
var assert=require('assert');
var Workspace=require('../src/stx-workspace-repository');
var TestData=require('../preview/stx-test-data');
var Workflow=require('../preview/stx-guided-workflow');
var Blueprints=require('../preview/stx-provider-blueprints');
function MemoryDriver(){this.records={};this.events={};}
MemoryDriver.prototype.get=function(id){return Promise.resolve(this.records[id]||null);};
MemoryDriver.prototype.getAll=function(){var self=this;return Promise.resolve(Object.keys(self.records).map(function(id){return self.records[id];}));};
MemoryDriver.prototype.getEvents=function(){var self=this;return Promise.resolve(Object.keys(self.events).map(function(id){return self.events[id];}));};
MemoryDriver.prototype.putMany=function(records){var self=this;records.forEach(function(r){self.records[r.id]=JSON.parse(JSON.stringify(r));});return Promise.resolve();};
MemoryDriver.prototype.appendEvents=function(events){var self=this;events.forEach(function(e){self.events[e.eventId]=JSON.parse(JSON.stringify(e));});return Promise.resolve();};
async function run(){
 var repo=Workspace.createRepository({driver:new MemoryDriver()}),scenarios=TestData.list();
 for(var i=0;i<scenarios.length;i++){
  var seeded=await TestData.seed(repo,scenarios[i].id),workflow=await Workflow.run(repo,seeded);
  assert.strictEqual(workflow.mechanism.kind,'mechanism');
  assert.strictEqual(workflow.strategy.kind,'strategy');
  assert.strictEqual(workflow.regressionTest.kind,'regression-test');
  assert.strictEqual(workflow.stages.length,9);
  assert.strictEqual(workflow.stages.filter(function(s){return s.status==='complete';}).length,5);
  var opened=await repo.openWorkspace(seeded.workspace.id);
  ['mechanism','strategy','regression-test'].forEach(function(kind){assert.strictEqual(opened.records.filter(function(r){return r.kind===kind;}).length,1);});
  assert.ok(opened.records.some(function(r){return r.kind==='strategy'&&r.data.steps.length===6;}));
  var selectedWorkflow=await Workflow.runForPlaylist(repo,seeded.playlist.id);
  assert.strictEqual(selectedWorkflow.stages.length,9);
  var blueprint=await Blueprints.build(repo,seeded.workspace.id,seeded.playlist.id);
  assert.strictEqual(blueprint.status,'built');
  assert.strictEqual(blueprint.blueprint.data.synthetic,true);
  assert.strictEqual(selectedWorkflow.synthetic,true);
  assert.ok(selectedWorkflow.stages.some(function(stage){return stage.id==='understand'&&stage.status==='complete';}));

  var validation=await Workflow.runChecks(repo,seeded.playlist.id);
  assert.strictEqual(validation.run.kind,'analysis');
  assert.strictEqual(validation.run.data.analysisType,'stx-regression-run');
  assert.strictEqual(validation.summary.total,10);
  assert.strictEqual(validation.summary.failed,0);
  assert.strictEqual(validation.summary.pending,6);
  assert.ok(validation.checks.some(function(check){return check.id==='live-resolution'&&check.status==='pending';}));
  assert.ok(validation.checks.some(function(check){return check.id==='playback-session'&&check.status==='pending';}));
  var linked=await repo.linkInvestigationCapture({workspaceId:seeded.workspace.id,playlistId:seeded.playlist.id,investigationId:'inv-'+scenarios[i].id,capture:{id:'capture-'+scenarios[i].id,label:'Verified live capture',track:'SUB',expectedPartCount:1,state:'complete'},parts:[{id:'part-'+scenarios[i].id,captureId:'capture-'+scenarios[i].id,partNumber:1,totalParts:1,byteLength:32,digest:'a'.repeat(64),mimeType:'application/octet-stream'}]});
  assert.strictEqual(linked.evidenceParts.length,1);
  assert.strictEqual(validation.checks.filter(function(check){return check.id==='evidence-link';})[0].status,'pending');
  var resolution=require('../src/stx-contracts').createRecord('request',{workspaceId:seeded.workspace.id,playlistId:seeded.playlist.id,evidenceType:'provider-source-resolution',ok:true,synthetic:false,sourceCount:1});
  await repo.saveRecord(resolution);
  var playbackSession= require('../src/stx-contracts').createRecord('playback-session',{workspaceId:seeded.workspace.id,playlistId:seeded.playlist.id,status:'playing',synthetic:false,events:[{name:'playback-started'},{name:'seeking'},{name:'seeked'},{name:'waiting'},{name:'canplay'},{name:'quality-switched',qualityIndex:2,qualityHeight:720}]});
  await repo.saveRecord(playbackSession);
  var playbackValidation=await Workflow.runChecks(repo,seeded.playlist.id);
  assert.strictEqual(playbackValidation.summary.pending,0);
  assert.strictEqual(playbackValidation.checks.filter(function(check){return check.id==='evidence-link';})[0].status,'pass');
  assert.strictEqual(playbackValidation.checks.filter(function(check){return check.status==='pass';}).length,10);
  assert.strictEqual(playbackValidation.checks.filter(function(check){return check.id==='quality-switch';})[0].status,'pass');
  var completedWorkflow=await Workflow.runForPlaylist(repo,seeded.playlist.id);
  assert.ok(completedWorkflow.stages.every(function(stage){return stage.status==='complete';}),'all workflow stages complete only after linked capture, live resolution, playback and zero-pending validation: '+JSON.stringify(completedWorkflow.stages));
  var after=await repo.openWorkspace(seeded.workspace.id);
  assert.ok(after.records.some(function(r){return r.id===validation.run.id&&r.data.playlistId===seeded.playlist.id;}));

 }
 var regressionOnlyDriver=new MemoryDriver(),regressionOnlyRepo=Workspace.createRepository({driver:regressionOnlyDriver});
 var regressionOnlySeed=await TestData.seed(regressionOnlyRepo,scenarios[0].id);
 Object.keys(regressionOnlyDriver.records).forEach(function(id){var record=regressionOnlyDriver.records[id];if(record.kind==='analysis'&&record.data&&record.data.analysisType!=='stx-regression-run')delete regressionOnlyDriver.records[id];});
 var regressionOnlyFirst=await Workflow.runChecks(regressionOnlyRepo,regressionOnlySeed.playlist.id);
 assert.strictEqual(regressionOnlyFirst.checks.filter(function(check){return check.id==='playlist-analysis';})[0].status,'fail','a regression run must not count as structural playlist analysis');
 var regressionOnlySecond=await Workflow.runChecks(regressionOnlyRepo,regressionOnlySeed.playlist.id);
 assert.strictEqual(regressionOnlySecond.checks.filter(function(check){return check.id==='playlist-analysis';})[0].status,'fail','repeated validation runs must not satisfy missing structural analysis');

 var partialSeed=await TestData.seed(repo,scenarios[0].id);
 var Contracts=require('../src/stx-contracts');
 var partialCapture=Contracts.createRecord('capture',{workspaceId:partialSeed.workspace.id,playlistId:partialSeed.playlist.id,expectedPartCount:2,evidencePartIds:['evp_partial'],state:'complete'});
 var partialPart=Contracts.createRecord('evidence-part',{workspaceId:partialSeed.workspace.id,playlistId:partialSeed.playlist.id,captureId:partialCapture.id,partNumber:1,totalParts:2,byteLength:16,digest:'d'.repeat(64),storage:'external-reference-only'});
 await repo.saveRecords([partialCapture,partialPart]);
 var partialValidation=await Workflow.runChecks(repo,partialSeed.playlist.id);
 assert.strictEqual(partialValidation.checks.filter(function(check){return check.id==='evidence-link';})[0].status,'fail','incomplete captures must fail validation even when records already exist');
 assert.strictEqual(partialValidation.run.data.result.incompleteCaptureCount,1);
 console.log('STX guided investigation workflow tests passed.');
}
run().catch(function(error){console.error(error);process.exitCode=1;});
