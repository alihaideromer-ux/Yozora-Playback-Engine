'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Workspace=require('../src/stx-workspace-repository');

function MemoryDriver(){
 this.records={};
 this.events={};
}
MemoryDriver.prototype.get=function(id){return Promise.resolve(this.records[id]||null);};
MemoryDriver.prototype.getAll=function(){return Promise.resolve(Object.keys(this.records).map(function(id){return this.records[id];},this));};
MemoryDriver.prototype.getEvents=function(){return Promise.resolve(Object.keys(this.events).map(function(id){return this.events[id];},this));};
MemoryDriver.prototype.putMany=function(records){
 var self=this;
 records.forEach(function(record){self.records[record.id]=JSON.parse(JSON.stringify(record));});
 return Promise.resolve();
};
MemoryDriver.prototype.appendEvents=function(events){
 var self=this;
 events.forEach(function(event){self.events[event.eventId]=JSON.parse(JSON.stringify(event));});
 return Promise.resolve();
};

async function run(){
 var driver=new MemoryDriver();
 var repository=Workspace.createRepository({driver:driver});
 assert.strictEqual(repository.databaseName,'stx_lab_workspace_v1');
 assert.strictEqual(repository.databaseVersion,1);
 await assert.rejects(repository.createWorkspace({title:'   '}),/title is required/);

 var created=await repository.createWorkspace({title:'Synthetic HLS workspace',description:'Repository acceptance test',format:'hls'});
 assert.ok(/^ws_[a-f0-9]{32}$/.test(created.workspace.id));
 assert.ok(/^pl_[a-f0-9]{32}$/.test(created.playlist.id));
 assert.strictEqual(created.workspace.data.primaryPlaylistId,created.playlist.id);
 assert.deepStrictEqual(created.workspace.data.playlistIds,[created.playlist.id]);
 assert.strictEqual(created.playlist.data.workspaceId,created.workspace.id);
 assert.strictEqual(created.playlist.data.lifecycle,'empty');

 var reopened=await repository.openWorkspace(created.workspace.id);
 assert.strictEqual(reopened.workspace.id,created.workspace.id);
 assert.strictEqual(reopened.playlists.length,1);
 assert.strictEqual(reopened.playlists[0].id,created.playlist.id);
 assert.strictEqual(reopened.records.length,2);

 var reopenedByFreshRepository=await Workspace.createRepository({driver:driver}).openWorkspace(created.workspace.id);
 assert.strictEqual(reopenedByFreshRepository.workspace.id,created.workspace.id,'reopening through a new repository instance preserves identity');

 var changed=JSON.parse(JSON.stringify(created.playlist));
 changed.data.lifecycle='captured';
 var saved=await repository.saveRecord(changed);
 assert.strictEqual(saved.revision,2);
 assert.strictEqual((await repository.openWorkspace(created.workspace.id)).playlists[0].data.lifecycle,'captured');

 var evidence=Contracts.createRecord('evidence-part',{captureId:'cap_test',partNumber:1,sha256:'abc',immutable:true});
 await repository.saveRecord(evidence);
 await assert.rejects(repository.saveRecord(Object.assign({},evidence,{data:{captureId:'cap_test',partNumber:1,sha256:'changed',immutable:true}})),/immutable/);

 var event=Contracts.createEvent('workspace.opened',{source:'test'},{
  correlationId:'cor_repository_test',
  workspaceId:created.workspace.id,
  playlistId:created.playlist.id,
  producer:{runtime:'lab',module:'stx-workspace-repository-test'}
 });
 await repository.appendEvent(event);
 var events=await repository.listEvents('cor_repository_test');
 assert.strictEqual(events.length,1);
 assert.strictEqual(events[0].workspaceId,created.workspace.id);
 assert.strictEqual((await repository.listEvents('cor_missing')).length,0);

 console.log('STX workspace repository tests passed.');
}
run().catch(function(error){console.error(error);process.exitCode=1;});
