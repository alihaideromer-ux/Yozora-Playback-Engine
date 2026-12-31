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
 {id:'asset',kind:'request',createdAt:'2026-12-31T00:00:05.000Z',data:{workspaceId:'ws-test',playlistId:'pl-test',probeBatchId:'batch-1',providerKey:'assets.example',url:'https://assets.example/player.css',eventType:'RESOURCE_REQUEST',method:'GET',contentType:'text/css'}}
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
var unlinked=Graph.build(records.map(function(record){var copy=JSON.parse(JSON.stringify(record));if(copy.data)delete copy.data.probeDetails;return copy;}),{workspaceId:'ws-test',playlistId:'pl-test',classifyTraffic:Intelligence.classifyTraffic,classifyEndpoint:Discovery.classifyEndpoint});
assert.strictEqual(unlinked.relationships.length,0,'co-occurring hosts without explicit context are not linked');
assert.strictEqual(graph.counts.sourceWebsites,1);
assert.strictEqual(graph.counts.players,1);
assert.strictEqual(graph.counts.streamingProviders,1);
console.log('STX site graph tests passed');
