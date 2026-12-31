'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Comparison=require('../preview/stx-provider-comparison');
function provider(key){return Contracts.createRecord('provider',{providerKey:key,name:key.toUpperCase()});}
function knowledge(p,id,capabilities){return Contracts.createRecord('analysis',{analysisType:'stx-provider-knowledge-v1',providerId:p.id,generatedAt:'2026-12-01T00:00:00.000Z',capabilities:{capabilities:capabilities.map(function(c){return {id:c.id,status:c.status,playlistScopes:c.scopes||[],evidenceRefs:c.refs||[]};})}},{id:id,createdAt:'2026-12-01T00:00:00.000Z'});}
var alpha=provider('alpha'),beta=provider('beta'),gamma=provider('gamma');
var delta=provider('delta');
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
var d=knowledge(delta,'kd',[
 {id:'source-resolution',status:'verified',scopes:[{playlistId:'delta-hls-3',status:'verified',evidenceRefs:['d-res']}]},
 {id:'authentication-context',status:'unknown',scopes:[{playlistId:'delta-hls-3',status:'unknown'}]},
 {id:'hls',status:'verified',scopes:[{playlistId:'delta-hls-3',status:'verified',evidenceRefs:['d-hls']}]},
 {id:'media-delivery',status:'verified',scopes:[{playlistId:'delta-hls-3',status:'verified',evidenceRefs:['d-media']}]},
 {id:'subtitles',status:'verified',scopes:[{playlistId:'delta-hls-3',status:'verified',evidenceRefs:['d-subs']}]},
 {id:'quality-switching',status:'verified',scopes:[{playlistId:'delta-hls-3',status:'verified',evidenceRefs:['d-quality']}]},
 {id:'seeking',status:'verified',scopes:[{playlistId:'delta-hls-3',status:'verified',evidenceRefs:['d-seek']}]},
 {id:'encryption',status:'unknown',scopes:[{playlistId:'delta-hls-3',status:'unknown'}]},
 {id:'recovery',status:'unknown',scopes:[{playlistId:'delta-hls-3',status:'unknown'}]}
]);
var records=[alpha,beta,gamma,delta,a,b,g,d];
var hls=Comparison.compareForRequirement(records,'hls');
assert.strictEqual(hls.providers[0].providerId,alpha.id,'HLS profile selects provider with exact playlist-scoped HLS proof');
assert.strictEqual(hls.providers[0].playlistId,'alpha-hls-1');
var betaHls=hls.providers.filter(function(x){return x.providerId===beta.id;})[0];
assert.strictEqual(betaHls.eligibility,'insufficient-evidence','DASH-only provider is not treated as HLS capable');
var gammaHls=hls.providers.filter(function(x){return x.providerId===gamma.id;})[0];
assert.strictEqual(gammaHls.eligibility,'requirements-verified','a verified playlist remains eligible when another playlist has an explicit failure');
assert.strictEqual(gammaHls.otherScopes.some(function(x){return x.playlistId==='gamma-mixed-1'&&x.eligibility==='blocked';}),true,'explicit HLS failure is retained for its own playlist');
var dash=Comparison.compareForRequirement(records,'dash');
assert.strictEqual(dash.providers[0].providerId,beta.id,'DASH profile selects only explicit DASH evidence');
assert.strictEqual(dash.providers[0].playlistId,'beta-dash-9');
var alphaDash=dash.providers.filter(function(x){return x.providerId===alpha.id;})[0];
assert.strictEqual(alphaDash.eligibility,'insufficient-evidence','missing DASH evidence remains unknown');
assert.strictEqual(gammaHls.playlistId,'gamma-mixed-2','a passing playlist does not get contaminated by a different playlist failure');
assert.strictEqual(gammaHls.availablePlaylistScopes,2,'separate playlist scopes remain individually visible');
assert.strictEqual(hls.method.indexOf('never combined')!==-1,true);
var subtitle=Comparison.compareForRequirement(records,'hls-subtitles');
assert.strictEqual(subtitle.providers[0].providerId,delta.id,'subtitle profile requires playlist-scoped subtitle proof');
assert.strictEqual(subtitle.providers[0].eligibility,'requirements-verified');
var adaptive=Comparison.compareForRequirement(records,'hls-adaptive');
assert.strictEqual(adaptive.providers[0].providerId,delta.id,'adaptive profile requires quality switching and seeking evidence');
assert.strictEqual(adaptive.providers[0].requiredCapabilities.filter(function(x){return x.status==='verified';}).length,5);
var complete=Comparison.compareForRequirement(records,'hls-complete');
var deltaComplete=complete.providers.filter(function(x){return x.providerId===delta.id;})[0];
assert.strictEqual(deltaComplete.eligibility,'insufficient-evidence','unknown auth, encryption and recovery cannot be inferred from HLS success');
assert.strictEqual(deltaComplete.requiredCapabilities.filter(function(x){return x.status==='unknown';}).length,3);
var encrypted=Comparison.compareForRequirement(records,'hls-encrypted');
assert.strictEqual(encrypted.providers.filter(function(x){return x.providerId===delta.id;})[0].eligibility,'insufficient-evidence','encryption remains unknown without explicit key-delivery evidence');

var basicRequest=Comparison.recommendForRequest(records,{format:'hls'});
var basicDelta=basicRequest.providers.filter(function(x){return x.providerId===delta.id;})[0];
assert.strictEqual(basicDelta.recommendation,'recommended','all requested capabilities verified on one playlist produces a recommendation');
var strictRequest=Comparison.recommendForRequest(records,{format:'hls',subtitles:true,adaptive:true,authentication:true,encryption:true,recovery:true});
var strictDelta=strictRequest.providers.filter(function(x){return x.providerId===delta.id;})[0];
assert.strictEqual(strictDelta.recommendation,'needs-validation','unknown requested capabilities prevent a recommendation');
assert.strictEqual(strictDelta.playlistId,'delta-hls-3','request recommendation retains exact playlist identity');
assert.strictEqual(strictRequest.request.encryption,true);
var dashRequest=Comparison.recommendForRequest(records,{format:'dash'});
assert.strictEqual(dashRequest.providers[0].providerId,beta.id,'DASH playback request recommends only explicit DASH evidence');
var resolutionOk=Contracts.createRecord('request',{providerId:delta.id,playlistId:'delta-hls-3',evidenceType:'provider-source-resolution',ok:true});
var resolutionFail=Contracts.createRecord('request',{providerId:delta.id,playlistId:'delta-hls-3',evidenceType:'provider-source-resolution',ok:false});
var otherPlaylistResolution=Contracts.createRecord('request',{providerId:delta.id,playlistId:'delta-hls-other',evidenceType:'provider-source-resolution',ok:true});
var playback=Contracts.createRecord('playback-session',{providerId:delta.id,playlistId:'delta-hls-3',events:[{name:'playback-started'},{name:'canplay'},{name:'seeked'},{name:'quality-switched'},{name:'playback-recovered'}]});
var outcomes=Comparison.observedOutcomes([resolutionOk,resolutionFail,otherPlaylistResolution,playback],delta.id,'delta-hls-3');
assert.strictEqual(outcomes.resolution.attempts,2,'only exact provider and playlist resolution attempts are counted');
assert.strictEqual(outcomes.resolution.resolved,1);
assert.strictEqual(outcomes.resolution.failed,1);
assert.strictEqual(outcomes.playback.started,1);
assert.strictEqual(outcomes.playback.mediaReady,1);
assert.strictEqual(outcomes.playback.recovered,1);
assert.strictEqual(outcomes.playback.seeked,1);
assert.strictEqual(outcomes.playback.qualitySwitched,1);
assert.strictEqual(outcomes.scope.playlistId,'delta-hls-3');
var syntheticResolution=Contracts.createRecord('request',{providerId:delta.id,playlistId:'delta-hls-3',evidenceType:'provider-source-resolution',ok:true,synthetic:true});
assert.strictEqual(Comparison.observedOutcomes([syntheticResolution],delta.id,'delta-hls-3').resolution.attempts,0,'synthetic records never count as real outcomes');
console.log('STX playlist-specific provider comparison tests passed.');
