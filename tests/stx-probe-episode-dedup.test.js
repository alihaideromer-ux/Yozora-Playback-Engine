'use strict';
var assert=require('assert');
var nodeCrypto=require('crypto');
var util=require('util');
var Contracts=require('../src/stx-contracts');
var Workspace=require('../src/stx-workspace-repository');
var Identity=require('../preview/stx-episode-identity');
global.TextEncoder=util.TextEncoder;
Object.defineProperty(global,'crypto',{configurable:true,writable:true,value:{subtle:{digest:function(algorithm,bytes){return Promise.resolve(nodeCrypto.createHash('sha256').update(Buffer.from(bytes)).digest());}}}});
global.STXContracts=Contracts;
global.document={readyState:'loading',addEventListener:function(){}};
var selectedPlaylistId=null;
global.window={
 STXContracts:Contracts,
 STXEpisodeIdentity:Identity,
 stxCurrentPlaylistId:function(){return selectedPlaylistId;},
 STXEvidenceIntelligence:{classifyTraffic:function(data){return data.classification&&String(data.classification).indexOf('HLS_')===0?{trafficClass:'playback',confidence:'high',reason:'HLS playlist',classifierVersion:1}:{trafficClass:'unknown',confidence:'low',reason:'test',classifierVersion:1};}}
};
require('../preview/stx-probe-connector');
var importBatch=global.window.STXProbeConnector.importBatch;
function MemoryDriver(){this.records={};this.events={};this.failNextAtomicWrite=false;}
MemoryDriver.prototype.get=function(id){return Promise.resolve(this.records[id]||null);};
MemoryDriver.prototype.getAll=function(){var self=this;return Promise.resolve(Object.keys(self.records).map(function(id){return self.records[id];}));};
MemoryDriver.prototype.getEvents=function(){var self=this;return Promise.resolve(Object.keys(self.events).map(function(id){return self.events[id];}));};
MemoryDriver.prototype.putMany=function(records){var self=this;records.forEach(function(record){self.records[record.id]=JSON.parse(JSON.stringify(record));});return Promise.resolve();};
MemoryDriver.prototype.appendEvents=function(events){var self=this;events.forEach(function(event){self.events[event.eventId]=JSON.parse(JSON.stringify(event));});return Promise.resolve();};
MemoryDriver.prototype.putManyAndAppendEvents=function(records,events){if(this.failNextAtomicWrite){this.failNextAtomicWrite=false;return Promise.reject(new Error('simulated atomic import transaction abort'));}var nextRecords=Object.assign({},this.records),nextEvents=Object.assign({},this.events);(records||[]).forEach(function(record){nextRecords[record.id]=JSON.parse(JSON.stringify(record));});(events||[]).forEach(function(event){nextEvents[event.eventId]=JSON.parse(JSON.stringify(event));});this.records=nextRecords;this.events=nextEvents;return Promise.resolve();};
function episodeEvents(number){
 var page='https://anixo.buzz/e/180136/'+number+'/sub?autoPlay=1';
 return [
  {type:'PAGE_START',url:page,method:'GET',details:{}},
  {type:'API_RESPONSE',url:'https://anixo.buzz/api/stream/m3u8',method:'GET',track:'SUB',trackConfidence:'HIGH',details:{pageUrl:page,status:200,contentType:'application/vnd.apple.mpegurl',classification:'HLS_MEDIA',body:'#EXTM3U\n#EXTINF:10,\nhttps://cdn.example.test/segment.ts',bodyLength:62,playlistFingerprint:'same-manifest',segmentCount:1,totalDurationSeconds:10}}
 ];
}
function unknownEpisodeEvents(){
 var response={type:'API_RESPONSE',url:'https://anixo.buzz/api/stream/m3u8',method:'GET',track:'SUB',trackConfidence:'HIGH',details:{status:200,contentType:'application/vnd.apple.mpegurl',classification:'HLS_MEDIA',body:'#EXTM3U\\n#EXTINF:10,\\nhttps://cdn.example.test/unknown.ts',bodyLength:68,playlistFingerprint:'unknown-manifest',segmentCount:1,totalDurationSeconds:10}};
 return [{type:'PAGE_START',url:'https://anixo.buzz/',method:'GET',details:{}},response,Object.assign({},response,{details:Object.assign({},response.details)})];
}
async function run(){
 var repo=Workspace.createRepository({driver:new MemoryDriver()}),created=await repo.createWorkspace({title:'[TEST] episode-scoped probe evidence',format:'hls'});
 selectedPlaylistId=created.playlist.id;
 var first=await importBatch(repo,created.workspace.id,{id:'capture-one',events:episodeEvents(1)});
 assert.strictEqual(first.newEvents,2,'first episode capture is stored');
 var firstEvents=await repo.listEvents();
 assert.strictEqual(firstEvents.length,2);
 var legacyOpened=await repo.openWorkspace(created.workspace.id),legacyRequests=legacyOpened.records.filter(function(record){return record.kind==='request'&&record.data.probeBatchId==='capture-one';});
 for(var legacyIndex=0;legacyIndex<legacyRequests.length;legacyIndex++){legacyRequests[legacyIndex].data.evidenceFingerprintVersion=1;await repo.saveRecord(legacyRequests[legacyIndex]);}
 assert.strictEqual(firstEvents[0].correlationId,firstEvents[1].correlationId,'events from one capture batch share a correlation ID');
 assert.strictEqual(firstEvents[1].causationId,firstEvents[0].eventId,'events preserve their within-batch causal order');
 var repeated=await importBatch(repo,created.workspace.id,{id:'capture-one-repeat',events:episodeEvents(1)});
 assert.strictEqual(repeated.newEvents,0,'same episode replay is deduplicated');
 assert.strictEqual(repeated.duplicateEvents,2);
 var dubEvents=episodeEvents(1);dubEvents[0].url=dubEvents[0].url.replace('/sub','/dub');dubEvents[1].track='DUB';dubEvents[1].details.pageUrl=dubEvents[1].details.pageUrl.replace('/sub','/dub');
 var dubReplay=await importBatch(repo,created.workspace.id,{id:'capture-one-dub',events:dubEvents});
 assert.strictEqual(dubReplay.newEvents,0,'identical evidence for the same episode is deduplicated across sub/dub labels');
 assert.strictEqual(dubReplay.duplicateEvents,2);
 var secondEpisode=await importBatch(repo,created.workspace.id,{id:'capture-two',events:episodeEvents(2)});
 assert.strictEqual(secondEpisode.newEvents,2,'a different episode is not deduplicated against the first episode');
 var allEvents=await repo.listEvents();
 assert.notStrictEqual(allEvents[2].correlationId,firstEvents[0].correlationId,'separate capture batches have separate correlation groups');
 var opened=await repo.openWorkspace(created.workspace.id);
 var requests=opened.records.filter(function(record){return record.kind==='request'&&record.data.probeBatchId;});
 assert.strictEqual(requests.length,4,'two unique observations per episode are retained');
 assert.deepStrictEqual(requests.filter(function(record){return record.data.episodeKey==='anixo.buzz:180136:1';}).length,2);
 assert.deepStrictEqual(requests.filter(function(record){return record.data.episodeKey==='anixo.buzz:180136:2';}).length,2);
 assert.strictEqual(opened.workspace.data.probeActiveEpisodeKey,'anixo.buzz:180136:2','active episode context survives separate probe batches');
 var unknownFirst=await importBatch(repo,created.workspace.id,{id:'unknown-capture-one',events:unknownEpisodeEvents()});
 var unknownSecond=await importBatch(repo,created.workspace.id,{id:'unknown-capture-two',events:unknownEpisodeEvents()});
 assert.strictEqual(unknownFirst.newEvents,2,'unknown episode evidence is deduplicated within its own batch');
 assert.strictEqual(unknownFirst.duplicateEvents,1);
 assert.strictEqual(unknownSecond.newEvents,2,'unknown episode evidence is not deduplicated against a different capture batch');
 assert.strictEqual(unknownSecond.duplicateEvents,1);
 var afterUnknown=await repo.openWorkspace(created.workspace.id);
 var unknownRequests=afterUnknown.records.filter(function(record){return record.kind==='request'&&record.data.probeBatchId&&record.data.probeBatchId.indexOf('unknown-capture-')===0;});
 assert.strictEqual(unknownRequests.length,4,'both unknown-episode captures remain available as separate evidence batches');
 assert.ok(unknownRequests.every(function(record){return record.data.episodeKey===null;}));

 var atomicDriver=new MemoryDriver(),atomicRepo=Workspace.createRepository({driver:atomicDriver}),atomicWorkspace=await atomicRepo.createWorkspace({title:'[TEST] atomic Probe import',format:'hls'});
 selectedPlaylistId=atomicWorkspace.playlist.id;
 var atomicBatch={id:'atomic-import-retry',events:episodeEvents(9)};
 atomicDriver.failNextAtomicWrite=true;
 await assert.rejects(importBatch(atomicRepo,atomicWorkspace.workspace.id,atomicBatch),/simulated atomic import transaction abort/);
 var afterAbort=await atomicRepo.openWorkspace(atomicWorkspace.workspace.id);
 assert.strictEqual(afterAbort.records.filter(function(record){return record.kind==='request'&&record.data.probeBatchId===atomicBatch.id;}).length,0,'aborted Lab import leaves no partial evidence records');
 assert.strictEqual((await atomicRepo.listEvents()).length,0,'aborted Lab import leaves no partial workspace events');
 var atomicRetry=await importBatch(atomicRepo,atomicWorkspace.workspace.id,atomicBatch);
 assert.strictEqual(atomicRetry.newEvents,2,'retry after transaction abort imports the complete batch');
 assert.strictEqual((await atomicRepo.openWorkspace(atomicWorkspace.workspace.id)).records.filter(function(record){return record.kind==='request'&&record.data.probeBatchId===atomicBatch.id;}).length,2,'successful retry persists all batch evidence records');
 assert.strictEqual((await atomicRepo.listEvents()).length,2,'successful retry persists all matching workspace events');
 console.log('STX episode-scoped probe deduplication tests passed.');
}
run().catch(function(error){console.error(error);process.exitCode=1;});