'use strict';
var assert=require('assert');
var Workspace=require('../src/stx-workspace-repository');
var TestData=require('../preview/stx-test-data');
function MemoryDriver(){this.records={};this.events={};}
MemoryDriver.prototype.get=function(id){return Promise.resolve(this.records[id]||null);};
MemoryDriver.prototype.getAll=function(){return Promise.resolve(Object.keys(this.records).map(function(id){return this.records[id];},this));};
MemoryDriver.prototype.getEvents=function(){return Promise.resolve(Object.keys(this.events).map(function(id){return this.events[id];},this));};
MemoryDriver.prototype.putMany=function(records){var self=this;records.forEach(function(r){self.records[r.id]=JSON.parse(JSON.stringify(r));});return Promise.resolve();};
MemoryDriver.prototype.appendEvents=function(events){var self=this;events.forEach(function(e){self.events[e.eventId]=JSON.parse(JSON.stringify(e));});return Promise.resolve();};
async function run(){
 var repo=Workspace.createRepository({driver:new MemoryDriver()}),scenarios=TestData.list();
 assert.strictEqual(scenarios.length,4);
 for(var i=0;i<scenarios.length;i++){
  var result=await TestData.seed(repo,scenarios[i].id);
  assert.strictEqual(result.workspace.data.title,'[TEST] '+scenarios[i].name);
  assert.strictEqual(result.playlist.data.lifecycle,'analyzed');
  assert.strictEqual(result.provider.kind,'provider');
  assert.strictEqual(result.source.data.providerId,result.provider.id);
  assert.strictEqual(result.finding.kind,'finding');
  assert.ok(result.resources.length>0);
  assert.strictEqual(result.provider.data.evidenceRefs[0].recordId,result.analysis.id);
 }
 await assert.rejects(TestData.seed(repo,'missing'),/Unknown STX test scenario/);
 console.log('STX test data library tests passed.');
}
run().catch(function(error){console.error(error);process.exitCode=1;});
