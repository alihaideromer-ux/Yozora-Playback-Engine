'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Comparison=require('../preview/stx-provider-comparison');
function provider(key){return Contracts.createRecord('provider',{providerKey:key,name:key.toUpperCase()});}
function knowledge(p,id,capabilities){return Contracts.createRecord('analysis',{analysisType:'stx-provider-knowledge-v1',providerId:p.id,generatedAt:'2026-12-01T00:00:00.000Z',capabilities:{capabilities:capabilities.map(function(c){return {id:c.id,status:c.status,playlistScopes:c.scopes||[],evidenceRefs:c.refs||[]};})}},{id:id,createdAt:'2026-12-01T00:00:00.000Z'});}
var alpha=provider('alpha'),beta=provider('beta'),gamma=provider('gamma');
var a=knowledge(alpha,'ka',[
 {id:'source-resolution',status:'verified',scopes:[{playlistId:'alpha-hls-1',status:'verified',evidenceRefs:['a-res']}]},
 {id:'hls',status:'verified',scopes:[{playlistId:'alpha-hls-1',status:'verified',evidenceRefs:['a-hls']}]},
 {id:'dash',status:'unknown',scopes:[{playlistId:'alpha-hls-1',status:'unknown'}]},
 {id:'media-delivery',status:'verified',scopes:[{playlistId:'alpha-hls-1',status:'verified',evidenceRefs:['a-seg']}]}
]);
var b=knowledge(beta,'kb',[
 {id:'source-resolution',status:'verified',scopes:[{playlistId:'beta-dash-9',status:'verified',evidenceRefs:['b-res']}]},
 {id:'hls',status:'unknown',scopes:[{playlistId:'beta-dash-9',status:'unknown'}]},
 {id:'dash',status:'verified',scopes:[{playlistId:'beta-dash-9',status:'verified',evidenceRefs:['b-dash']}]},
 {id:'media-delivery',status:'verified',scopes:[{playlistId:'beta-dash-9',status:'verified',evidenceRefs:['b-seg']}]}
]);
var g=knowledge(gamma,'kg',[
 {id:'source-resolution',status:'verified',scopes:[{playlistId:'gamma-mixed-1',status:'verified',evidenceRefs:['g-res']},{playlistId:'gamma-mixed-2',status:'verified',evidenceRefs:['g-res2']}]},
 {id:'hls',status:'verified',scopes:[{playlistId:'gamma-mixed-1',status:'failed',evidenceRefs:['g-hls-fail']},{playlistId:'gamma-mixed-2',status:'verified',evidenceRefs:['g-hls-pass']}]},
 {id:'media-delivery',status:'verified',scopes:[{playlistId:'gamma-mixed-1',status:'verified',evidenceRefs:['g-seg']},{playlistId:'gamma-mixed-2',status:'verified',evidenceRefs:['g-seg2']}]}
]);
var records=[alpha,beta,gamma,a,b,g];
var hls=Comparison.compareForRequirement(records,'hls');
assert.strictEqual(hls.providers[0].providerId,alpha.id,'HLS profile selects provider with exact playlist-scoped HLS proof');
assert.strictEqual(hls.providers[0].playlistId,'alpha-hls-1');
assert.strictEqual(hls.providers[1].eligibility,'insufficient-evidence','DASH-only provider is not treated as HLS capable');
assert.strictEqual(hls.providers[2].eligibility,'blocked','explicit HLS failure is retained for its own playlist');
var dash=Comparison.compareForRequirement(records,'dash');
assert.strictEqual(dash.providers[0].providerId,beta.id,'DASH profile selects only explicit DASH evidence');
assert.strictEqual(dash.providers[0].playlistId,'beta-dash-9');
assert.strictEqual(dash.providers[1].eligibility,'insufficient-evidence','missing DASH evidence remains unknown');
var gammaHls=hls.providers.filter(function(x){return x.providerId===gamma.id;})[0];
assert.strictEqual(gammaHls.playlistId,'gamma-mixed-2','a passing playlist does not get contaminated by a different playlist failure');
assert.strictEqual(gammaHls.availablePlaylistScopes,2,'separate playlist scopes remain individually visible');
assert.strictEqual(hls.method.indexOf('never combined')!==-1,true);
console.log('STX playlist-specific provider comparison tests passed.');
