'use strict';
var assert=require('assert');
var Contracts=require('../preview/src/stx-contracts');
var createRepository=require('../preview/src/stx-workspace-repository').createRepository;
var Blueprints=require('../preview/stx-provider-blueprints');
var Workflow=require('../preview/stx-guided-workflow');
var rows={},events=[];
var driver={
 get:function(id){return Promise.resolve(rows[id]||null);},
 getAll:function(){return Promise.resolve(Object.keys(rows).map(function(key){return rows[key];}));},
 getEvents:function(){return Promise.resolve(events.slice());},
 putMany:function(items){items.forEach(function(item){rows[item.id]=item;});return Promise.resolve();},
 appendEvents:function(items){events=events.concat(items);return Promise.resolve();}
};
var repository=createRepository({driver:driver});
repository.createWorkspace({title:'Blueprint test'}).then(function(created){
 var analysis=Contracts.createRecord('analysis',{workspaceId:created.workspace.id,playlistId:created.playlist.id,analysisType:'fixture',status:'complete'});
 var provider=Contracts.createRecord('provider',{workspaceId:created.workspace.id,providerKey:'xanime',name:'Xanime',classification:{authMode:'cookie',validity:'expirable',authorization:'signed',delivery:'proxy',playlist:'multi-variant'},confidence:'medium',evidenceRefs:[{recordId:analysis.id,kind:'analysis'}],sourceIds:[],observed:{statuses:{401:1,403:2,429:1},authSignals:['HTTP 401 observed','HTTP 403 observed'],variantCount:4,encryptionMethods:[]}});
 var playlist=Object.assign({},created.playlist,{revision:2,data:Object.assign({},created.playlist.data,{providerId:provider.id})});
 return repository.saveRecords([analysis,provider,playlist]).then(function(){
  return Blueprints.build(repository,created.workspace.id,created.playlist.id).then(function(first){
   assert.strictEqual(first.status,'built');
   assert.strictEqual(first.verified,false);
   assert.strictEqual(first.blueprint.data.status,'draft');
   assert.ok(first.mechanisms.length>=7);
   assert.strictEqual(first.provider.data.blueprintId,first.blueprint.id);
   var ids=first.mechanisms.map(function(item){return item.id;}),eventCountAfterFirst=events.length;
   return Blueprints.build(repository,created.workspace.id,created.playlist.id).then(function(second){
    assert.strictEqual(second.blueprint.id,first.blueprint.id);
    assert.strictEqual(second.status,'unchanged');
    assert.strictEqual(events.length,eventCountAfterFirst,'refreshing unchanged evidence must not append duplicate blueprint events');
    assert.deepStrictEqual(second.mechanisms.map(function(item){return item.id;}),ids);
    var run=Contracts.createRecord('analysis',{workspaceId:created.workspace.id,playlistId:created.playlist.id,analysisType:'stx-regression-run',status:'complete',synthetic:false,result:{summary:{passed:9,failed:0,pending:0,total:9}}});
    return repository.saveRecord(run).then(function(){
     return Blueprints.build(repository,created.workspace.id,created.playlist.id).then(function(third){
      assert.strictEqual(third.verified,true);
      assert.strictEqual(third.blueprint.data.status,'verified');
      assert.ok(third.mechanisms.every(function(item){return item.data.status==='verified';}));
      assert.strictEqual(third.regressionTest.data.status,'validated');
      var checkCount=third.regressionTest.data.checks.length;
      return Workflow.runForPlaylist(repository,created.playlist.id).then(function(workflow){assert.strictEqual(workflow.regressionTest.data.checks.length,checkCount,'guided refresh must preserve blueprint regression checks');}).then(function(){assert.ok(events.some(function(event){return event.kind==='provider.blueprint-built';}));
     });
    });
   });
  });
 });
}).then(function(){process.stdout.write('STX provider blueprint tests passed.\n');}).catch(function(error){process.stderr.write((error.stack||String(error))+'\n');process.exitCode=1;});
