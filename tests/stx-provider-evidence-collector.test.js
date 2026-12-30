'use strict';
var assert=require('assert');
var Collector=require('../preview/stx-provider-evidence-collector');
var provider={kind:'provider',id:'provider-1',data:{providerKey:'xanime'}};
var candidate={id:'candidate-1',data:{providerId:'provider-1',spec:{deliverySignals:{segmentPatterns:[{}],keyPatterns:[]},sourceShape:{subtitles:[{}]}}}};
var plan={data:{providerId:'provider-1',checks:[]}};
var blueprint={data:{playlistId:'playlist-1'}};
function request(id,url,extra){return {kind:'request',id:id,data:Object.assign({providerId:'provider-1',providerKey:'xanime',playlistId:'playlist-1',url:url,status:200},extra||{})};}
var records=[
 provider,
 request('resolve-1','https://api.xanime.test/resolve/episode',{evidenceType:'provider-source-resolution',ok:true}),
 request('auth-1','https://api.xanime.test/session',{evidenceType:'provider-auth-context-validation',ok:true}),
 request('playlist-1','https://cdn.xanime.test/master.m3u8'),
 request('segment-1','https://cdn.xanime.test/segment-001.ts'),
 request('subtitle-1','https://cdn.xanime.test/en.vtt'),
 {kind:'resource',id:'resource-playlist',data:{requestId:'playlist-1',body:'#EXTM3U\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="English",LANGUAGE="en",URI="en.vtt"\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\nsegment-001.ts\n#EXT-X-ENDLIST',location:'https://cdn.xanime.test/master.m3u8'}},
 {kind:'playback-session',id:'session-1',data:{providerId:'provider-1',playlistId:'playlist-1',events:[{name:'playback-started'},{name:'seeked'},{name:'canplay'},{name:'quality-switched'}]}}
];
var result=Collector.collect(records,plan,candidate,blueprint);
function status(id){return result.checks.filter(function(c){return c.id===id;})[0].status;}
assert.strictEqual(status('fresh-resolution'),'passed');
assert.strictEqual(status('auth-context'),'passed');
assert.strictEqual(status('playlist-retrieval'),'passed');
assert.strictEqual(status('media-delivery'),'passed');
assert.strictEqual(status('subtitle-delivery'),'passed');
assert.strictEqual(status('playback-resilience'),'passed');
assert.strictEqual(result.summary.passed,6);\nvar unrelated=records.map(function(r){if(r.id==='segment-1')return Object.assign({},r,{data:Object.assign({},r.data,{url:'https://cdn.xanime.test/unrelated.ts'})});return r;});\nvar mismatch=Collector.collect(unrelated,plan,candidate,blueprint);\nassert.strictEqual(mismatch.checks.filter(function(c){return c.id==='media-delivery';})[0].status,'needs-evidence','Unrelated segment requests must not satisfy playlist delivery evidence');
var empty=Collector.collect([],plan,candidate,blueprint);
assert.strictEqual(empty.summary.passed,0);
assert.ok(empty.checks.every(function(c){return c.status==='needs-evidence'||c.status==='not-applicable';}));
assert.strictEqual(empty.checks.filter(function(c){return c.id==='auth-context';})[0].status,'needs-evidence');
assert.strictEqual(empty.checks.filter(function(c){return c.id==='playback-resilience';})[0].status,'needs-evidence');
var wrongPlaylist=Collector.collect(records.filter(function(r){return !r.data||r.data.playlistId!=='playlist-1';}),plan,candidate,blueprint);
assert.strictEqual(wrongPlaylist.summary.passed,0);
console.log('STX provider evidence collector tests passed.');
