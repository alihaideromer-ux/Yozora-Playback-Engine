'use strict';
var assert=require('assert');
var context=require('../preview/stx-workspace-context');
var contracts=require('../preview/src/stx-contracts');
var repository=require('../preview/src/stx-workspace-repository').createRepository;
assert.deepStrictEqual(context.readIds('?workspaceId=ws_1&playlistId=pl_1'),{workspaceId:'ws_1',playlistId:'pl_1'});
assert.deepStrictEqual(context.readIds(''),{workspaceId:'',playlistId:''});
var nav=context.addIds('./source-registry.html',{workspaceId:'ws_1',playlistId:'pl_1'});
assert.ok(nav.indexOf('workspaceId=ws_1')!==-1);
assert.ok(nav.indexOf('playlistId=pl_1')!==-1);
var records={};
var driver={
 get:function(id){return Promise.resolve(records[id]||null);},
 getAll:function(){return Promise.resolve(Object.keys(records).map(function(k){return records[k];}));},
 getEvents:function(){return Promise.resolve([]);},
 putMany:function(items){items.forEach(function(item){records[item.id]=item;});return Promise.resolve();},
 appendEvents:function(items){records.events=(records.events||[]).concat(items);return Promise.resolve();}
};
var repo=repository({driver:driver});
repo.createWorkspace({title:'Context test'}).then(function(created){
 return context.resolve(repo,{workspaceId:created.workspace.id,playlistId:created.playlist.id}).then(function(resolved){
  assert.strictEqual(resolved.active,true);
  assert.strictEqual(resolved.workspace.id,created.workspace.id);
  assert.strictEqual(resolved.playlist.id,created.playlist.id);
  var event=context.createEvent(resolved,'test.context-linked',{safe:true},contracts,'test-module','cor_test');
  assert.strictEqual(event.workspaceId,created.workspace.id);
  assert.strictEqual(event.playlistId,created.playlist.id);
  assert.strictEqual(event.correlationId,'cor_test');
  return context.resolve(repo,{workspaceId:created.workspace.id,playlistId:'pl_other'}).then(function(){throw new Error('Cross-workspace playlist should be rejected.');},function(error){
   assert.ok(/does not belong/.test(error.message));
   return context.resolve(repo,{workspaceId:created.workspace.id,playlistId:''}).then(function(){throw new Error('Incomplete context should be rejected.');},function(incomplete){
    assert.ok(/incomplete/.test(incomplete.message));
    return context.resolve(repo,{}).then(function(empty){assert.strictEqual(empty.active,false);});
   });
  });
 });
}).then(function(){process.stdout.write('STX workspace context tests passed.\\n');}).catch(function(error){process.stderr.write((error.stack||String(error))+'\\n');process.exitCode=1;});
