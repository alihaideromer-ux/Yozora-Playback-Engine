'use strict';
var assert=require('assert');
var Contracts=require('../preview/src/stx-contracts');
var createRepository=require('../preview/src/stx-workspace-repository').createRepository;
var Bridge=require('../preview/stx-runtime-bridge');
var rows={},events=[];
var driver={
 get:function(id){return Promise.resolve(rows[id]||null);},
 getAll:function(){return Promise.resolve(Object.keys(rows).map(function(key){return rows[key];}));},
 getEvents:function(){return Promise.resolve(events.slice());},
 putMany:function(items){items.forEach(function(item){rows[item.id]=item;});return Promise.resolve();},
 appendEvents:function(items){events=events.concat(items);return Promise.resolve();}
};
var repository=createRepository({driver:driver}),active=null;
var bridge=Bridge.create({repository:repository,contracts:Contracts,getContext:function(){return active;}});
repository.createWorkspace({title:'Runtime bridge test'}).then(function(created){
 active={workspaceId:created.workspace.id,playlistId:created.playlist.id,correlationId:'cor_test'};
 var provider=Contracts.createRecord('provider',{workspaceId:created.workspace.id,providerKey:'Xanime',name:'Xanime',classification:{},confidence:'low',evidenceRefs:[]});
 return repository.saveRecord(provider).then(function(){
  var linked=Object.assign({},created.playlist,{revision:created.playlist.revision+1,data:Object.assign({},created.playlist.data,{providerId:provider.id})});
  return repository.saveRecord(linked);
 }).then(function(){
  return bridge.record('provider.health-updated',{providerKey:'renamed-provider-label',status:'healthy'},{providerKey:'renamed-provider-label',module:'test',dedupeKey:'health-1'});
 }).then(function(first){
  assert.strictEqual(first.workspaceId,created.workspace.id);
  assert.strictEqual(first.playlistId,created.playlist.id);
  assert.strictEqual(first.providerId,provider.id);
  assert.strictEqual(first.sourceId,undefined);
  return bridge.record('provider.health-updated',{providerKey:'renamed-provider-label',status:'healthy'},{providerKey:'renamed-provider-label',module:'test',dedupeKey:'health-1'});
 }).then(function(duplicate){
  assert.strictEqual(duplicate.duplicate,true);
  return bridge.record('source.health-updated',{providerKey:'another-label',status:'degraded'},{providerKey:'another-label',module:'test'});
 }).then(function(second){
  assert.strictEqual(second.correlationId,'cor_test');
  assert.strictEqual(second.causationId,events[0].eventId);
  active={workspaceId:created.workspace.id,playlistId:'pl_wrong'};
  return bridge.record('bad.context',{},{}).then(function(){throw new Error('Invalid context was accepted.');},function(error){assert.ok(/does not belong/.test(error.message));});
 }).then(function(){
  active=null;
  return bridge.record('no.context',{},{}).then(function(result){assert.strictEqual(result,null);});
 });
}).then(function(){
 assert.strictEqual(events.length,2);
 process.stdout.write('STX runtime bridge tests passed.\n');
}).catch(function(error){process.stderr.write((error.stack||String(error))+'\n');process.exitCode=1;});
