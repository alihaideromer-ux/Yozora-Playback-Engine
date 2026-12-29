'use strict';
var assert=require('assert');
var Workspace=require('../src/stx-workspace-repository');
var TestData=require('../preview/stx-test-data');
var Workflow=require('../preview/stx-guided-workflow');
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
  var validation=await Workflow.runChecks(repo,seeded.playlist.id);
  assert.strictEqual(validation.run.kind,'analysis');
  assert.strictEqual(validation.run.data.analysisType,'stx-regression-run');
  assert.strictEqual(validation.summary.total,6);
  assert.strictEqual(validation.summary.failed,0);
  assert.strictEqual(validation.summary.pending,3);
  assert.ok(validation.checks.some(function(check){return check.id==='live-resolution'&&check.status==='pending';}));
  assert.ok(validation.checks.some(function(check){return check.id==='playback-repeatability'&&check.status==='pending';}));
  var after=await repo.openWorkspace(seeded.workspace.id);
  assert.ok(after.records.some(function(r){return r.id===validation.run.id&&r.data.playlistId===seeded.playlist.id;}));

 }
 console.log('STX guided investigation workflow tests passed.');
}
run().catch(function(error){console.error(error);process.exitCode=1;});
