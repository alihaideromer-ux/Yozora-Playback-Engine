'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Workspace=require('../src/stx-workspace-repository');

function MemoryDriver(){
 this.records={};
 this.events={};
 this.leases={};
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

MemoryDriver.prototype.acquireLease=function(key,ownerId,now,expiresAt){
 var current=this.leases[key],result={acquired:false,expired:false,previousOwnerId:null,previousExpiresAt:null};
 if(current){result.previousOwnerId=current.ownerId;result.previousExpiresAt=current.expiresAt;result.expired=current.expiresAt<=now;}
 if(!current||result.expired||current.ownerId===ownerId){this.leases[key]={leaseKey:key,ownerId:ownerId,expiresAt:expiresAt};result.acquired=true;}
 return Promise.resolve(result);
};
MemoryDriver.prototype.releaseLease=function(key,ownerId){
 if(this.leases[key]&&this.leases[key].ownerId===ownerId)delete this.leases[key];
 return Promise.resolve();
};

async function run(){
 var driver=new MemoryDriver();
 var repository=Workspace.createRepository({driver:driver});
 assert.strictEqual(repository.databaseName,'stx_lab_workspace_v1');
 assert.strictEqual(repository.databaseVersion,2,'lease store is added through a versioned IndexedDB upgrade');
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

 var leaseOwnerA='tab-a',leaseOwnerB='tab-b';
 var leaseA=await repository.acquireKnowledgeRefreshLease(created.workspace.id,'provider-x',leaseOwnerA,90000);
 var otherRepository=Workspace.createRepository({driver:driver});
 var leaseB=await otherRepository.acquireKnowledgeRefreshLease(created.workspace.id,'provider-x',leaseOwnerB,90000);
 assert.strictEqual(leaseA.acquired,true,'first tab acquires the persistent provider lease');
 assert.strictEqual(leaseB.acquired,false,'another repository instance cannot acquire the active provider lease');
 await repository.releaseKnowledgeRefreshLease(leaseA);
 leaseB=await otherRepository.acquireKnowledgeRefreshLease(created.workspace.id,'provider-x',leaseOwnerB,90000);
 assert.strictEqual(leaseB.acquired,true,'second tab can acquire the lease after owner releases it');
 await otherRepository.releaseKnowledgeRefreshLease(leaseB);
 driver.leases['provider-knowledge|'+created.workspace.id+'|provider-expired']={leaseKey:'provider-knowledge|'+created.workspace.id+'|provider-expired',ownerId:'crashed-tab',expiresAt:Date.now()-1000};
 var recoveredLease=await repository.acquireKnowledgeRefreshLease(created.workspace.id,'provider-expired','new-tab',90000);
 assert.strictEqual(recoveredLease.acquired,true,'expired lease can be reclaimed');
 assert.strictEqual(recoveredLease.expired,true,'repository reports that the reclaimed lease was expired');
 assert.strictEqual(recoveredLease.previousOwnerId,'crashed-tab','recovery retains previous owner metadata');
 await repository.releaseKnowledgeRefreshLease(recoveredLease);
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

 var provider=Contracts.createRecord('provider',{workspaceId:created.workspace.id,providerKey:'test-provider',name:'Test provider'});
 await repository.saveRecord(provider);
 var providerPlaylist=(await repository.openWorkspace(created.workspace.id)).playlists[0];
 providerPlaylist.data.providerId=provider.id;
 await repository.saveRecord(providerPlaylist);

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
 assert.ok(linked.refreshEvent,'a new linked capture emits a provider knowledge refresh event');
 assert.strictEqual(linked.refreshEvent.kind,'provider.knowledge-refresh-needed');
 assert.strictEqual(linked.refreshEvent.providerId,provider.id);
 assert.strictEqual(linked.refreshEvent.payload.captureId,linked.capture.id);
 assert.strictEqual(linked.refreshEvent.payload.reason,'new-investigation-capture-linked');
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
 assert.strictEqual(linkedAgain.refreshEvent.eventId,linked.refreshEvent.eventId,'duplicate capture imports reuse the original refresh event');
 assert.strictEqual((await repository.listEvents()).filter(function(event){return event.kind==='provider.knowledge-refresh-needed'&&event.payload.captureId===linked.capture.id;}).length,1,'duplicate imports do not duplicate refresh events');
 assert.strictEqual(linkedAgain.capture.id,linked.capture.id);
 assert.strictEqual((await repository.openWorkspace(created.workspace.id)).records.filter(function(record){return record.kind==='evidence-part';}).length,2);
 assert.ok((await repository.openWorkspace(created.workspace.id)).playlists[0].data.captureIds.indexOf(linked.capture.id)!==-1);
 await assert.rejects(repository.linkInvestigationCapture({
  workspaceId:created.workspace.id,playlistId:created.playlist.id,
  investigationId:'investigation-original-1',capture:externalCapture,
  parts:[Object.assign({},externalParts[0],{digest:'c'.repeat(64)}),externalParts[1]]
 }),/does not match source part|different evidence-part count/);

 var request=Contracts.createRecord('request',{
  workspaceId:created.workspace.id,playlistId:created.playlist.id,providerId:provider.id,
  method:'GET',url:'https://provider.example/master.m3u8',status:200,synthetic:false
 });
 await repository.saveRecord(request);
 var requestEvents=(await repository.listEvents()).filter(function(item){return item.kind==='provider.knowledge-refresh-needed'&&item.payload.sourceRecordId===request.id;});
 assert.strictEqual(requestEvents.length,1,'new provider request evidence marks knowledge dirty');
 assert.strictEqual(requestEvents[0].providerId,provider.id,'request event stays within the exact provider scope');
 assert.strictEqual(requestEvents[0].payload.sourceRecordKind,'request');
 var updatedRequest=Object.assign({},request,{data:Object.assign({},request.data,{status:206})});
 await repository.saveRecord(updatedRequest);
 requestEvents=(await repository.listEvents()).filter(function(item){return item.kind==='provider.knowledge-refresh-needed'&&item.payload.sourceRecordId===request.id;});
 assert.strictEqual(requestEvents.length,2,'a new request revision creates a new refresh signal');

 var resource=Contracts.createRecord('resource',{
  workspaceId:created.workspace.id,playlistId:created.playlist.id,requestId:request.id,
  location:'https://provider.example/master.m3u8',body:'#EXTM3U\\n#EXT-X-ENDLIST',synthetic:false
 });
 await repository.saveRecord(resource);
 var resourceEvent=(await repository.listEvents()).filter(function(item){return item.kind==='provider.knowledge-refresh-needed'&&item.payload.sourceRecordId===resource.id;})[0];
 assert.ok(resourceEvent,'new playlist/resource response evidence marks knowledge dirty');
 assert.strictEqual(resourceEvent.providerId,provider.id,'resource provider is resolved through its originating request');

 var session=Contracts.createRecord('analysis',{
  workspaceId:created.workspace.id,playlistId:created.playlist.id,providerId:provider.id,
  analysisType:'stx-provider-regression-session-v1',status:'in-progress',steps:[]
 });
 await repository.saveRecord(session);
 var sessionEvent=(await repository.listEvents()).filter(function(item){return item.kind==='provider.knowledge-refresh-needed'&&item.payload.sourceRecordId===session.id;})[0];
 assert.ok(sessionEvent,'a regression session result marks provider knowledge dirty');
 assert.strictEqual(sessionEvent.payload.reason,'provider-regression-result-added');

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
