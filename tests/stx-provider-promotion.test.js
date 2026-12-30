'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Promotion=require('../preview/stx-provider-promotion');
var provider=Contracts.createRecord('provider',{workspaceId:'w1',providerKey:'xanime',name:'Xanime'});
var learning=Contracts.createRecord('analysis',{analysisType:'stx-provider-learning-v1',providerId:provider.id,captureCount:3,episodeCount:3,evidenceRefs:['r1','r2','r3','r4'],patterns:[
 {category:'resolver',host:'api.example',method:'GET',pathPattern:'/resolve/{id}',occurrences:3,captureCount:3,episodeCount:3,confidence:'high',repeatability:'cross-capture',evidenceRefs:['r1','r2','r3']},
 {category:'playlist',host:'cdn.example',method:'GET',pathPattern:'/hls/master.m3u8',occurrences:3,captureCount:3,episodeCount:3,confidence:'high',repeatability:'cross-capture',evidenceRefs:['r2','r3','r4']},
 {category:'subtitle',host:'cdn.example',method:'GET',pathPattern:'/subs/en.vtt',occurrences:2,captureCount:2,episodeCount:2,evidenceRefs:['r3','r4']}
],playlistPatterns:[{playlistKind:'master',variantMode:'multi-variant',encryptionMethods:[],renditionTypes:['subtitles'],captureCount:2,episodeCount:2,evidenceRefs:['r3','r4']}]});
var candidate=Promotion.derive(provider,Object.assign({id:learning.id},learning.data),null);
assert.strictEqual(candidate.status,'candidate-ready');
assert.strictEqual(candidate.promotionStatus,'blocked-unverified');
assert.strictEqual(candidate.readiness.passed,5);
assert.ok(candidate.spec.resolver.pathPattern.indexOf('?')===-1);
assert.ok(candidate.unknowns.some(function(x){return /authentication/.test(x);}));
var weak=Promotion.derive(provider,{captureCount:1,episodeCount:1,patterns:[],playlistPatterns:[],evidenceRefs:[]},null);
assert.strictEqual(weak.status,'insufficient-evidence');
assert.strictEqual(weak.readiness.passed,0);
assert.ok(!JSON.stringify(candidate).includes('token='));
console.log('STX provider promotion tests passed.');
