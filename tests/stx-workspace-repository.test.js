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
MemoryDriver.prototype.putManyAndAppendEvents=function(records,events){
 if(this.failNextAtomicWrite){this.failNextAtomicWrite=false;return Promise.reject(new Error('simulated IndexedDB transaction abort'));}
 var nextRecords=Object.assign({},this.records),nextEvents=Object.assign({},this.events);
 (records||[]).forEach(function(record){nextRecords[record.id]=JSON.parse(JSON.stringify(record));});
 (events||[]).forEach(function(event){nextEvents[event.eventId]=JSON.parse(JSON.stringify(event));});
 this.records=nextRecords;this.events=nextEvents;return Promise.resolve();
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

 var playlistCatalog=await repository.listPlaylists();
 assert.strictEqual(playlistCatalog.length,1);
 assert.strictEqual(playlistCatalog[0].playlist.id,created.playlist.id);
 assert.strictEqual(playlistCatalog[0].workspace.id,created.workspace.id);
 assert.strictEqual(playlistCatalog[0].workspaceTitle,'Synthetic HLS workspace');
 assert.strictEqual(playlistCatalog[0].isTest,false);
 var testWorkspace=await repository.createWorkspace({title:'[TEST] saved fixture',format:'hls',playlistTitle:'Token test playlist'});
 playlistCatalog=await repository.listPlaylists();
 assert.strictEqual(playlistCatalog.length,2);
 assert.ok(playlistCatalog.some(function(item){return item.playlist.id===testWorkspace.playlist.id&&item.isTest;}),'test playlists are discoverable alongside saved playlists');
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

 var externalCapture={id:'capture-original-1',label:'Verified HLS capture',track:'SUB',expectedPartCount:2,state:'receiving'};
 var externalParts=[
  {id:'capture-original-1:1',captureId:externalCapture.id,partNumber:1,totalParts:2,byteLength:128,digest:'a'.repeat(64),mimeType:'application/vnd.apple.mpegurl',receivedAt:'2026-12-29T10:00:00.000Z',payload:new ArrayBuffer(128)},
  {id:'capture-original-1:2',captureId:externalCapture.id,partNumber:2,totalParts:2,byteLength:64,digest:'b'.repeat(64),mimeType:'application/octet-stream',receivedAt:'2026-12-29T10:01:00.000Z',payload:new ArrayBuffer(64)}
 ];
 await assert.rejects(repository.linkInvestigationCapture({workspaceId:created.workspace.id,playlistId:created.playlist.id,investigationId:'investigation-incomplete',capture:externalCapture,parts:[externalParts[0]]}),/Capture is incomplete/);
 await assert.rejects(repository.linkInvestigationCapture({workspaceId:created.workspace.id,playlistId:created.playlist.id,investigationId:'investigation-number-gap',capture:externalCapture,parts:[externalParts[0],Object.assign({},externalParts[1],{partNumber:3,totalParts:3})]}),/Capture is incomplete|totalParts/);
 var linked=await repository.linkInvestigationCapture({
  workspaceId:created.workspace.id,playlistId:created.playlist.id,
  investigationId:'investigation-original-1',capture:externalCapture,parts:externalParts
 });
 assert.strictEqual(linked.alreadyLinked,false);
 assert.strictEqual(linked.evidenceParts.length,2);
 assert.strictEqual(linked.capture.data.externalCaptureId,externalCapture.id);
 assert.strictEqual(linked.capture.data.evidenceStorage,'external-reference-only');
 assert.strictEqual(linked.evidenceParts[0].data.externalPartId,externalParts[0].id);
 assert.strictEqual(linked.evidenceParts[0].data.digest,externalParts[0].digest);
 assert.strictEqual(Object.prototype.hasOwnProperty.call(linked.evidenceParts[0].data,'payload'),false,'raw evidence bytes are not copied into STX');
 var linkedAgain=await repository.linkInvestigationCapture({
  workspaceId:created.workspace.id,playlistId:created.playlist.id,
  investigationId:'investigation-original-1',capture:externalCapture,parts:externalParts
 });
 assert.strictEqual(linkedAgain.alreadyLinked,true,'repeating a matching bridge operation is idempotent');
 assert.strictEqual(linkedAgain.capture.id,linked.capture.id);
 assert.strictEqual((await repository.openWorkspace(created.workspace.id)).records.filter(function(record){return record.kind==='evidence-part';}).length,2);
 assert.ok((await repository.openWorkspace(created.workspace.id)).playlists[0].data.captureIds.indexOf(linked.capture.id)!==-1);
 await assert.rejects(repository.linkInvestigationCapture({
  workspaceId:created.workspace.id,playlistId:created.playlist.id,
  investigationId:'investigation-original-1',capture:externalCapture,
  parts:[Object.assign({},externalParts[0],{digest:'c'.repeat(64)}),externalParts[1]]
 }),/does not match source part|different evidence-part count/);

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

 var atomicRecord=Contracts.createRecord('request',{workspaceId:created.workspace.id,playlistId:created.playlist.id,providerKey:'atomic.example.test',eventType:'API_RESPONSE',method:'GET',url:'https://atomic.example.test/master.m3u8',status:200,contentType:'application/vnd.apple.mpegurl',observedAt:new Date().toISOString(),synthetic:false});
 var atomicEvent=Contracts.createEvent('probe.capture-event',{requestId:atomicRecord.id,probeEventType:'API_RESPONSE'},{workspaceId:created.workspace.id,playlistId:created.playlist.id,correlationId:'cor_atomic_batch_test',producer:{runtime:'browser',module:'stx-probe-connector'}});
 driver.failNextAtomicWrite=true;
 await assert.rejects(repository.saveBatch([atomicRecord],[atomicEvent]),/simulated IndexedDB transaction abort/);
 assert.strictEqual(await driver.get(atomicRecord.id),null,'aborted atomic batch leaves no evidence records');
 assert.strictEqual((await repository.listEvents('cor_atomic_batch_test')).length,0,'aborted atomic batch leaves no workspace events');
 await repository.saveBatch([atomicRecord],[atomicEvent]);
 assert.strictEqual((await driver.get(atomicRecord.id)).id,atomicRecord.id,'successful atomic batch stores evidence records');
 assert.strictEqual((await repository.listEvents('cor_atomic_batch_test')).length,1,'successful atomic batch stores matching workspace events');

 console.log('STX workspace repository tests passed.');
}
run().catch(function(error){console.error(error);process.exitCode=1;});
