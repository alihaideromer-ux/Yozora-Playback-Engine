'use strict';
var assert=require('assert');
var Workspace=require('../src/stx-workspace-repository');
var Ingestion=require('../src/stx-playlist-ingestion');
var Registry=require('../src/stx-provider-registry');
var Contracts=require('../src/stx-contracts');
var Inspector=require('../preview/playlist-inspector');
function MemoryDriver(){this.records={};this.events={};}
MemoryDriver.prototype.get=function(id){return Promise.resolve(this.records[id]||null);};
MemoryDriver.prototype.getAll=function(){var self=this;return Promise.resolve(Object.keys(this.records).map(function(id){return self.records[id];}));};
MemoryDriver.prototype.getEvents=function(){var self=this;return Promise.resolve(Object.keys(this.events).map(function(id){return self.events[id];}));};
MemoryDriver.prototype.putMany=function(records){var self=this;records.forEach(function(record){self.records[record.id]=JSON.parse(JSON.stringify(record));});return Promise.resolve();};
MemoryDriver.prototype.appendEvents=function(events){var self=this;events.forEach(function(event){self.events[event.eventId]=JSON.parse(JSON.stringify(event));});return Promise.resolve();};
async function run(){
 var repository=Workspace.createRepository({driver:new MemoryDriver()});
 var created=await repository.createWorkspace({title:'STX provider registry test',format:'hls'});
 var raw='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1200000,RESOLUTION=1280x720\n720/index.m3u8\n';
 var parsed=Inspector.parse(raw,'https://media.example.test/master.m3u8?token=never-store');
 var ingested=await Ingestion.ingestParsedPlaylist(repository,{
  workspaceId:created.workspace.id,playlistId:created.playlist.id,
  source:{url:'https://media.example.test/master.m3u8?token=never-store',provenance:'fixture'},
  parsed:parsed
 });
 var unknown=await Registry.registerProvider(repository,{workspaceId:created.workspace.id,name:'Unverified Provider',providerKey:'Unverified Provider',correlationId:'corr-provider-link'});
 assert.strictEqual(unknown.created,true);
 assert.strictEqual(unknown.provider.data.providerKey,'unverified-provider');
 assert.strictEqual(Registry.normalizeKey('www.anixo.example'),Registry.normalizeKey('anixo.example'),'www and apex hosts share one canonical key');
 assert.strictEqual(Registry.normalizeKey('https://www.anixo.example/path'),Registry.normalizeKey('anixo.example'),'provider URLs normalize to their hostname');
 assert.notStrictEqual(Registry.normalizeKey('anixo.example'),Registry.normalizeKey('cdn.anixo.example'),'distinct subdomains remain distinct provider identities');
 assert.deepStrictEqual(unknown.provider.data.classification,{authMode:'unknown',validity:'unknown',authorization:'unknown',delivery:'unknown',playlist:'unknown'});
 assert.strictEqual(unknown.provider.data.confidence,'unknown');
 var same=await Registry.registerProvider(repository,{workspaceId:created.workspace.id,name:'Unverified Provider v2',providerKey:'unverified provider'});
 assert.strictEqual(same.created,false);
 assert.strictEqual(same.provider.id,unknown.provider.id);
 assert.strictEqual(same.provider.revision,2);
 await assert.rejects(Registry.registerProvider(repository,{workspaceId:created.workspace.id,name:'Bad classification',classification:{authMode:'guess'}}),/Unsupported provider classification/);
 var classified=await Registry.registerProvider(repository,{workspaceId:created.workspace.id,name:'Evidence-backed provider',providerKey:'evidence-backed-provider',classification:{authMode:'token'},confidence:'low',evidenceRefs:[ingested.analysis.id]});
 assert.strictEqual(classified.provider.data.classification.authMode,'token');
 assert.deepStrictEqual(classified.provider.data.evidenceRefs,[{recordId:ingested.analysis.id,kind:'analysis'}]);
 await assert.rejects(Registry.registerProvider(repository,{workspaceId:created.workspace.id,name:'Bad evidence',evidenceRefs:['cap_missing']}),/evidence reference is missing/);
 var linked=await Registry.linkSourceProvider(repository,{workspaceId:created.workspace.id,playlistId:created.playlist.id,sourceId:ingested.source.id,providerId:unknown.provider.id,confidence:'low',correlationId:unknown.event.correlationId,causationId:unknown.event.eventId});
 assert.strictEqual(linked.source.data.providerId,unknown.provider.id);
 assert.strictEqual(linked.playlist.data.providerId,unknown.provider.id);
 assert.deepStrictEqual(linked.provider.data.sourceIds,[ingested.source.id]);
 assert.strictEqual(linked.event.kind,'source.provider-linked');
 assert.strictEqual(linked.event.correlationId,unknown.event.correlationId,'provider registration and source linking share one correlation');
 assert.strictEqual(linked.event.causationId,unknown.event.eventId,'source linking explicitly follows provider registration');
 var reopened=await repository.openWorkspace(created.workspace.id);
 assert.strictEqual(reopened.records.filter(function(r){return r.kind==='provider';}).length,2);
 assert.strictEqual(reopened.records.filter(function(r){return r.kind==='source';})[0].data.providerId,unknown.provider.id);

 var canonical=await Registry.registerProvider(repository,{workspaceId:created.workspace.id,name:'Anixo',providerKey:'anixo.example'});
 var alias=Contracts.createRecord('provider',{workspaceId:created.workspace.id,providerKey:'www.anixo.example',name:'www Anixo',classification:{authMode:'unknown',validity:'unknown',authorization:'unknown',delivery:'unknown',playlist:'unknown'},confidence:'low',sourceIds:[],evidenceRefs:[{recordId:ingested.analysis.id,kind:'analysis'}],identityStatus:'identified'});
 await repository.saveRecord(alias);
 var before=await repository.openWorkspace(created.workspace.id);
 var sourceBefore=before.records.filter(function(r){return r.kind==='source';})[0];
 var playlistBefore=before.playlists[0];
 await repository.saveRecords([
  Object.assign({},sourceBefore,{data:Object.assign({},sourceBefore.data,{providerId:alias.id})}),
  Object.assign({},playlistBefore,{data:Object.assign({},playlistBefore.data,{providerId:alias.id})})
 ]);
 var merged=await Registry.mergeProviderProfiles(repository,{workspaceId:created.workspace.id,canonicalProviderId:canonical.provider.id,duplicateProviderId:alias.id});
 assert.strictEqual(merged.duplicate.data.identityStatus,'merged');
 assert.strictEqual(merged.duplicate.data.mergedInto,canonical.provider.id);
 assert.deepStrictEqual(merged.canonical.data.evidenceRefs,[{recordId:ingested.analysis.id,kind:'analysis'}],'duplicate evidence references move to the canonical profile');
 var after=await repository.openWorkspace(created.workspace.id);
 assert.strictEqual(after.records.filter(function(r){return r.kind==='source';})[0].data.providerId,canonical.provider.id);
 assert.strictEqual(after.playlists[0].data.providerId,canonical.provider.id);
 assert.strictEqual(after.workspace.data.providerIds.indexOf(alias.id),-1);
 assert.notStrictEqual(after.records.filter(function(r){return r.id===alias.id;})[0],undefined,'legacy alias record remains available');
 var repeated=await Registry.mergeProviderProfiles(repository,{workspaceId:created.workspace.id,canonicalProviderId:canonical.provider.id,duplicateProviderId:alias.id});
 assert.strictEqual(repeated.alreadyMerged,true,'repeating the same merge is idempotent');
 await assert.rejects(Registry.mergeProviderProfiles(repository,{workspaceId:created.workspace.id,canonicalProviderId:unknown.provider.id,duplicateProviderId:alias.id}),/already merged into another provider/);
 var events=await repository.listEvents(linked.event.correlationId);
 assert.strictEqual(events.length,2);
 await assert.rejects(Registry.linkSourceProvider(repository,{workspaceId:created.workspace.id,playlistId:'pl_wrong',sourceId:ingested.source.id,providerId:unknown.provider.id}),/does not belong/);
 await assert.rejects(Registry.linkSourceProvider(repository,{workspaceId:created.workspace.id,playlistId:created.playlist.id,sourceId:ingested.source.id,providerId:'prv_wrong'}),/does not belong to the selected workspace/);
 assert.strictEqual(JSON.stringify(reopened.records).indexOf('never-store'),-1);
 console.log('STX provider registry tests passed.');
}
run().catch(function(error){console.error(error);process.exitCode=1;});
