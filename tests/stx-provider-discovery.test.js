'use strict';
var assert=require('assert');
var Discovery=require('../preview/stx-provider-discovery');
var cases=[
 ['https://api.example.test/api/stream/resolve?id=1','resolver'],
 ['https://cdn.example.test/hls/master.m3u8?token=x','playlist'],
 ['https://cdn.example.test/subtitles/en.vtt','subtitle'],
 ['https://cdn.example.test/segments/001.ts','media-segment'],
 ['https://api.example.test/auth/token','authentication'],
 ['https://api.example.test/graphql','api'],
 ['https://cdn.example.test/keys/segment.key','encryption-key']
];
cases.forEach(function(test){
 var result=Discovery.classifyEndpoint(test[0]);
 assert.strictEqual(result.category,test[1],test[0]+' should be classified as '+test[1]);
 assert.ok(result.confidence==='high'||result.confidence==='medium');
});
assert.strictEqual(Discovery.classifyEndpoint('https://unknown.example.test/a/b').category,'unknown');
assert.strictEqual(Discovery.normalizeHost('https://www.Example.test:443/path'),'example.test');
var groups=Discovery.groupHosts(['www.example.test','api.example.test','cdn.other.test','example.test','api.example.test']);
assert.strictEqual(groups.length,2,'only exact hosts and clear subdomains should be grouped');
var example=groups.filter(function(group){return group.canonicalHost==='example.test';})[0];
assert.deepStrictEqual(example.hosts,['api.example.test','example.test']);
assert.strictEqual(example.confidence,'medium');
var other=groups.filter(function(group){return group.canonicalHost==='cdn.other.test';})[0];
assert.strictEqual(other.confidence,'high');
console.log('STX provider discovery tests passed ('+cases.length+' endpoint categories, host-family grouping).');
