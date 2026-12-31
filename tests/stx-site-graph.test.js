'use strict';
var assert=require('assert');
var Discovery=require('../preview/stx-provider-discovery');
var Intelligence=require('../preview/stx-evidence-intelligence');
var Graph=require('../preview/stx-site-graph');
var records=[
 {id:'source',kind:'request',createdAt:'2026-12-31T00:00:00.000Z',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'batch-1',providerKey:'anixio.example',url:'https://anixio.example/watch/episode-1',eventType:'PAGE_START',method:'GET'}},
 {id:'frame',kind:'request',createdAt:'2026-12-31T00:00:01.000Z',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'batch-1',providerKey:'player.example',url:'https://player.example/embed/abc',eventType:'IFRAME_NAVIGATION',method:'GET',probeDetails:{pageUrl:'https://anixio.example/watch/episode-1',iframeUrl:'https://player.example/embed/abc'}}},
 {id:'stream',kind:'request',createdAt:'2026-12-31T00:00:02.000Z',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'batch-1',providerKey:'stream.example',url:'https://stream.example/hls/master.m3u8',eventType:'RESOURCE_REQUEST',method:'GET',probeDetails:{frameUrl:'https://player.example/embed/abc'}}},
 {id:'api',kind:'request',createdAt:'2026-12-31T00:00:03.000Z',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'batch-1',providerKey:'provider-api.example',url:'https://provider-api.example/api/v2/session',eventType:'RESOURCE_REQUEST',method:'GET'}},
 {id:'ads',kind:'request',createdAt:'2026-12-31T00:00:04.000Z',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'batch-1',providerKey:'ads.example',url:'https://ads.example/vast/impression',eventType:'RESOURCE_REQUEST',method:'GET'}},
 {id:'asset',kind:'request',createdAt:'2026-12-31T00:00:05.000Z',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'batch-1',providerKey:'assets.example',url:'https://assets.example/player.css',eventType:'RESOURCE_REQUEST',method:'GET',contentType:'text/css'}},
 {id:'jw-runtime',kind:'request',createdAt:'2026-12-31T00:00:06.000Z',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'batch-1',providerKey:'ssl.p.jwpcdn.com',url:'https://ssl.p.jwpcdn.com/player/v/8.36.7/jwplayer.js',eventType:'RESOURCE_REQUEST',method:'GET',probeDetails:{Referer:'https://anixio.example/'}}},
 {id:'media',kind:'request',createdAt:'2026-12-31T00:00:07.000Z',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'batch-1',providerKey:'media2.anix.re',url:'https://media2.anix.re/video/segment.ts',eventType:'RESOURCE_REQUEST',method:'GET',probeDetails:{Referer:'https://anixio.example/'}}}
];
var graph=Graph.build(records,{workspaceId:'ws-test',playlistId:'pl-test',classifyTraffic:Intelligence.classifyTraffic,classifyEndpoint:Discovery.classifyEndpoint});
function host(name){return graph.nodes.filter(function(node){return node.host===name;})[0];}
assert.ok(host('anixio.example').roles.indexOf('source-website')!==-1,'top-level page navigation identifies the source website');
assert.ok(host('player.example').roles.indexOf('player')!==-1,'explicit iframe metadata identifies the player host');
assert.ok(host('stream.example').roles.indexOf('streaming-provider')!==-1,'HLS playlist evidence identifies the streaming host');
assert.ok(host('provider-api.example').roles.indexOf('provider-api')!==-1,'API endpoint evidence identifies a provider API even without a media extension');
assert.ok(host('ads.example').roles.indexOf('supporting-service')!==-1,'advertising hosts remain supporting services');
assert.ok(host('anixio.example').roles.indexOf('provider-api')===-1,'a source page route is not misidentified as a provider API');
assert.strictEqual(graph.counts.providerApis,1,'only the endpoint-backed provider API is counted');
assert.ok(graph.relationships.some(function(edge){return edge.from==='anixio.example'&&edge.to==='player.example'&&edge.kind==='embeds-player';}),'explicit page and iframe metadata links source to player');
assert.ok(graph.relationships.some(function(edge){return edge.from==='player.example'&&edge.to==='stream.example'&&edge.kind==='initiated-provider-request';}),'frame context links player to streaming request');
var anixoCapture=[
 {id:'anixo-page',kind:'request',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'anixo-batch',providerKey:'anixo.buzz',url:'https://anixo.buzz/e/180136/1/sub?autoPlay=1',eventType:'PAGE_START',method:'GET'}},
 {id:'anixo-resolve',kind:'request',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'anixo-batch',providerKey:'anixo.buzz',url:'https://anixo.buzz/api/stream/resolve?id=180136',eventType:'RESOURCE_REQUEST',method:'GET',probeDetails:{Referer:'https://anixo.buzz/e/180136/1/sub'}}},
 {id:'anixo-m3u8',kind:'request',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'anixo-batch',providerKey:'anixo.buzz',url:'https://anixo.buzz/api/stream/m3u8?t=redacted',eventType:'RESOURCE_REQUEST',method:'GET',probeDetails:{Referer:'https://anixo.buzz/e/180136/1/sub'}}},
 {id:'jw-assets',kind:'request',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'anixo-batch',providerKey:'ssl.p.jwpcdn.com',url:'https://ssl.p.jwpcdn.com/player/v/8.36.7/jwplayer.js',eventType:'RESOURCE_REQUEST',method:'GET',probeDetails:{Referer:'https://anixo.buzz/'}}},
 {id:'anix-media',kind:'request',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'anixo-batch',providerKey:'media2.anix.re',url:'https://media2.anix.re/stream/segment-001.ts',eventType:'RESOURCE_REQUEST',method:'GET',probeDetails:{Referer:'https://anixo.buzz/'}}}
];
var anixoGraph=Graph.build(anixoCapture,{workspaceId:'ws-test',playlistId:'pl-test',classifyTraffic:Intelligence.classifyTraffic,classifyEndpoint:Discovery.classifyEndpoint});
var anixo=anixoGraph.nodes.filter(function(node){return node.host==='anixo.buzz';})[0];
assert.ok(anixo.roles.indexOf('source-website')!==-1&&anixo.roles.indexOf('provider-api')!==-1&&anixo.roles.indexOf('streaming-provider')!==-1,'one source host can also serve its own resolver and playlist API');
assert.ok(anixoGraph.nodes.some(function(node){return node.host==='ssl.p.jwpcdn.com'&&node.roles.indexOf('player-runtime')!==-1;}),'the observed JW Player CDN is classified as player runtime');
assert.ok(anixoGraph.nodes.some(function(node){return node.host==='media2.anix.re'&&node.roles.indexOf('streaming-provider')!==-1;}),'the observed media host is classified as a streaming provider');
assert.strictEqual(anixoGraph.counts.players,0,'the capture does not invent an iframe/player host when no player document was observed');
assert.strictEqual(anixoGraph.relationships.filter(function(edge){return edge.kind==='page-context-request';}).length,2,'Referer connects the source page context to player assets and media requests');
assert.ok(!anixoGraph.relationships.some(function(edge){return edge.kind==='initiated-provider-request';}),'Referer alone does not claim a player-to-stream dependency');
var unlinked=Graph.build(records.map(function(record){var copy=JSON.parse(JSON.stringify(record));if(copy.data)delete copy.data.probeDetails;return copy;}),{workspaceId:'ws-test',playlistId:'pl-test',classifyTraffic:Intelligence.classifyTraffic,classifyEndpoint:Discovery.classifyEndpoint});
assert.strictEqual(unlinked.relationships.length,0,'co-occurring hosts without explicit context are not linked');
assert.strictEqual(graph.counts.sourceWebsites,1);
assert.strictEqual(graph.counts.players,1);
assert.strictEqual(graph.counts.streamingProviders,2);
assert.strictEqual(graph.counts.playerRuntimeHosts,1,'JW Player CDN assets are identified as player runtime, not an iframe host');
assert.ok(host('ssl.p.jwpcdn.com').roles.indexOf('player-runtime')!==-1,'player runtime CDN assets are recognized');
assert.ok(host('media2.anix.re').roles.indexOf('streaming-provider')!==-1,'media segment host is recognized as a streaming provider');
assert.ok(graph.relationships.some(function(edge){return edge.from==='anixio.example'&&edge.to==='ssl.p.jwpcdn.com'&&edge.kind==='page-context-request';}),'Referer context links the source page to player runtime assets');
assert.ok(graph.relationships.some(function(edge){return edge.from==='anixio.example'&&edge.to==='media2.anix.re'&&edge.kind==='page-context-request';}),'Referer context links the source page to media requests');
console.log('STX site graph tests passed');
