'use strict';
var assert=require('assert');
var fs=require('fs');
var crypto=require('crypto');
var Contracts=require('../src/stx-contracts');
var Workspace=require('../src/stx-workspace-repository');
var Ingestion=require('../src/stx-playlist-ingestion');
var Inspector=require('../preview/playlist-inspector');
function MemoryDriver(){this.records={};this.events={};}
MemoryDriver.prototype.get=function(id){return Promise.resolve(this.records[id]||null);};
MemoryDriver.prototype.getAll=function(){var self=this;return Promise.resolve(Object.keys(this.records).map(function(id){return self.records[id];}));};
MemoryDriver.prototype.getEvents=function(){var self=this;return Promise.resolve(Object.keys(this.events).map(function(id){return self.events[id];}));};
MemoryDriver.prototype.putMany=function(records){var self=this;records.forEach(function(record){self.records[record.id]=JSON.parse(JSON.stringify(record));});return Promise.resolve();};
MemoryDriver.prototype.appendEvents=function(events){var self=this;events.forEach(function(event){self.events[event.eventId]=JSON.parse(JSON.stringify(event));});return Promise.resolve();};
async function run(){
 var driver=new MemoryDriver();
 var repository=Workspace.createRepository({driver:driver});
 var created=await repository.createWorkspace({title:'STX ingestion acceptance',format:'hls'});
 var raw=fs.readFileSync(__dirname+'/stx-sample-master.m3u8');
 var parsed=Inspector.parse(raw.toString('utf8'),'https://cdn.example.test/title/master.m3u8?token=DO_NOT_STORE');
 var digest=crypto.createHash('sha256').update(raw).digest('hex');
 var result=await Ingestion.ingestParsedPlaylist(repository,{
  workspaceId:created.workspace.id,playlistId:created.playlist.id,
  source:{url:'https://cdn.example.test/title/master.m3u8?token=DO_NOT_STORE',deliveryMode:'direct',provenance:'fixture'},
  parsed:parsed,inputDigest:digest,inputByteLength:raw.length,
  parserId:'YozoraPlaylistInspector',parserVersion:'fixture-test-v1'
 });
 assert.strictEqual(result.playlist.data.lifecycle,'analyzed');
 assert.strictEqual(result.playlist.data.format,'hls');
 assert.strictEqual(result.resources.length,3);
 assert.strictEqual(result.analysis.data.result.variantCount,2);
 assert.strictEqual(result.analysis.data.result.renditionCount,1);
 assert.strictEqual(result.playlist.data.resourceIds.length,3);
 assert.strictEqual(result.source.data.location.host,'cdn.example.test');
 assert.strictEqual(JSON.stringify(result.savedRecords).indexOf('DO_NOT_STORE'),-1,'token values must not enter persisted records');
 assert.strictEqual(JSON.stringify(result.savedRecords).indexOf('master.m3u8'),-1,'raw URL paths must not enter persisted records');
 var reopened=await repository.openWorkspace(created.workspace.id);
 assert.strictEqual(reopened.playlists[0].id,created.playlist.id);
 assert.strictEqual(reopened.playlists[0].data.sourceId,result.source.id);
 assert.strictEqual(reopened.records.filter(function(record){return record.kind==='resource';}).length,3);
 assert.strictEqual(reopened.records.filter(function(record){return record.kind==='analysis';}).length,1);
 var events=await repository.listEvents(result.events[0].correlationId);
 assert.strictEqual(events.length,2);
 assert.strictEqual(events[1].causationId,events[0].eventId);
 await assert.rejects(Ingestion.ingestParsedPlaylist(repository,{
  workspaceId:created.workspace.id,playlistId:'pl_missing',
  source:{url:'https://cdn.example.test/a.m3u8'},parsed:parsed
 }),/does not belong/);
 await assert.rejects(Ingestion.ingestParsedPlaylist(repository,{
  workspaceId:created.workspace.id,playlistId:created.playlist.id,
  source:{url:'https://cdn.example.test/a.m3u8'},parsed:parsed,inputDigest:'not-a-digest'
 }),/SHA-256/);
 console.log('STX playlist ingestion tests passed.');
}
run().catch(function(error){console.error(error);process.exitCode=1;});
