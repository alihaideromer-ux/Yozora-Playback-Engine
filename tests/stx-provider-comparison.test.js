'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Comparison=require('../preview/stx-provider-comparison');
var p1=Contracts.createRecord('provider',{providerKey:'alpha',name:'Alpha'});
var p2=Contracts.createRecord('provider',{providerKey:'beta',name:'Beta'});
var p3=Contracts.createRecord('provider',{providerKey:'gamma',name:'Gamma'});
function knowledge(provider,createdAt,capabilities,reliability,httpRate,id){
 return Contracts.createRecord('analysis',{analysisType:'stx-provider-knowledge-v1',providerId:provider.id,generatedAt:createdAt,capabilities:{capabilities:capabilities.map(function(x){return {id:x[0],status:x[1],evidenceRefs:x[2]||[]};})},reliability:{score:reliability},behaviour:{httpOutcomes:{successRate:httpRate}}},{id:id,createdAt:createdAt});
}
var old=knowledge(p1,'2026-01-01',[['source-resolution','failed'],['hls','failed'],['media-delivery','failed']],10,20,'old');
var latest=knowledge(p1,'2026-02-01',[['source-resolution','verified',['r1']],['hls','verified',['r2']],['media-delivery','verified',['r3']],['seeking','untested']],80,90,'latest');
var beta=knowledge(p2,'2026-02-01',[['source-resolution','verified',['b1']],['hls','failed',['b2']],['media-delivery','verified',['b3']]],95,99,'beta-k');
var gamma=knowledge(p3,'2026-02-01',[['source-resolution','unknown'],['hls','unknown'],['media-delivery','unknown']],null,null,'gamma-k');
var result=Comparison.compare([p1,p2,p3,old,latest,beta,gamma]);
assert.strictEqual(result.providers.length,3);
assert.strictEqual(result.providers[0].providerId,p1.id,'verified core capability provider ranks ahead of blocked and unknown providers');
assert.strictEqual(result.providers[0].eligibility,'core-capabilities-verified');
assert.strictEqual(result.providers[0].score,83,'weighted score uses capability, reliability and HTTP evidence');
assert.strictEqual(result.providers[0].knowledgeId,'latest','latest knowledge snapshot is selected');
assert.strictEqual(result.providers[1].eligibility,'blocked','explicit failed required capability blocks core readiness');
assert.strictEqual(result.providers[2].eligibility,'insufficient-evidence','unknown capability evidence is not treated as a pass');
assert.strictEqual(result.providers[2].score,null,'missing evidence inputs do not create a numeric score');
assert.ok(result.method.indexOf('HTTP rate is not playback success')!==-1);
var custom=Comparison.compare([p1,latest],{requiredCapabilities:['source-resolution']});
assert.strictEqual(custom.providers[0].eligibility,'core-capabilities-verified');
console.log('STX provider comparison tests passed.');
