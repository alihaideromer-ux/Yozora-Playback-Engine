'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Workspace=require('../src/stx-workspace-repository');
var Inspector=require('../preview/playlist-inspector');
global.YozoraPlaylistInspector=Inspector;
var Intelligence=require('../preview/stx-evidence-intelligence');
function MemoryDriver(){this.records={};this.events={};}
MemoryDriver.prototype.get=function(id){return Promise.resolve(this.records[id]||null);};
MemoryDriver.prototype.getAll=function(){return Promise.resolve(Object.keys(this.records).map(function(id){return this.records[id];},this));};
MemoryDriver.prototype.getEvents=function(){return Promise.resolve(Object.keys(this.events).map(function(id){return this.events[id];},this));};
MemoryDriver.prototype.putMany=function(records){var self=this;records.forEach(function(r){self.records[r.id]=JSON.parse(JSON.stringify(r));});return Promise.resolve();};
MemoryDriver.prototype.appendEvents=function(events){var self=this;events.forEach(function(e){self.events[e.eventId]=JSON.parse(JSON.stringify(e));});return Promise.resolve();};
async function run(){
 var repo=Workspace.createRepository({driver:new MemoryDriver()});
 var created=await repo.createWorkspace({title:'[TEST] evidence intelligence',format:'hls'});
 var w=created.workspace.id,p=created.playlist.id;
 var request1=Contracts.createRecord('request',{workspaceId:w,playlistId:p,providerKey:'cdn.example.test',eventType:'API_RESPONSE',method:'GET',url:'https://cdn.example.test/master.m3u8?token',status:200,observedAt:'2026-12-30T00:00:00.000Z',probeBatchId:'batch-a',synthetic:false});
 var request2=Contracts.createRecord('request',{workspaceId:w,playlistId:p,providerKey:'api.example.test',eventType:'HTTP_ERROR',method:'GET',url:'https://api.example.test/resolve?id',status:403,observedAt:'2026-12-30T00:00:01.000Z',probeBatchId:'batch-a',synthetic:false});
 var master='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1200000,RESOLUTION=1280x720\n720/index.m3u8\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="English",LANGUAGE="en",URI="sub/en.m3u8"';
 var resource=Contracts.createRecord('resource',{workspaceId:w,playlistId:p,requestId:request1.id,resourceType:'hls-playlist',classification:'HLS_MASTER',location:'https://cdn.example.test/master.m3u8',body:master,bodyLength:master.length,synthetic:false});
 await repo.saveRecords([request1,request2,resource]);
 var report=await Intelligence.process(repo,w,p,{batchId:'batch-a'});
 assert.strictEqual(report.requestCount,2);
 assert.strictEqual(report.playlistCount,1);
 assert.strictEqual(report.parsedPlaylistCount,1);
 assert.strictEqual(report.requestFlow.length,2);
 assert.ok(report.requestFlow.some(function(x){return x.host==='api.example.test'&&x.statuses[403]===1;}));
 assert.ok(report.findings.some(function(x){return x.data.category==='probe-authorization';}));
 assert.ok(report.analysis.data.observations.playlistAnalyses[0].result.variantCount===1);
 assert.ok(report.analysis.data.observations.playlistAnalyses[0].result.subtitleRenditionCount===1);
 var again=await Intelligence.process(repo,w,p,{batchId:'batch-a'});
 assert.strictEqual(again.analysis.id,report.analysis.id,'processing the same batch is idempotent');
 var latest=await Intelligence.latest(repo,w,p);
 assert.strictEqual(latest.analysis.id,report.analysis.id);
 console.log('STX evidence intelligence tests passed');
}
run().catch(function(error){console.error(error);process.exitCode=1;});
