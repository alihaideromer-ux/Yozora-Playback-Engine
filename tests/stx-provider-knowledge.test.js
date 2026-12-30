'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Knowledge=require('../preview/stx-provider-knowledge');
var provider=Contracts.createRecord('provider',{workspaceId:'w1',providerKey:'xanime',name:'Xanime'});
function session(id,playlist,status,refs,date){return Contracts.createRecord('analysis',{analysisType:'stx-provider-regression-session-v1',providerId:provider.id,playlistId:playlist,startedAt:date,status:'in-progress',steps:[{checkId:'playlist-retrieval',title:'Playlist retrieval',status:status,evidenceRefs:refs}]},{id:id,createdAt:date});}
var current=session('s-current','pl-1','failed',['fail-ref'],'2026-12-01T00:00:00.000Z');
var stale=session('s-stale','pl-1','passed',['old-ref'],'2026-11-01T00:00:00.000Z');
var records=[provider,current,stale];
var inputs={
 learning:{requestCount:12,captureCount:3,episodeCount:2,patterns:[{key:'api|GET|resolver|/resolve',host:'api.example',category:'resolver',pathPattern:'/resolve',occurrences:8,captureCount:3,statuses:{200:7,403:1},evidenceRefs:['req1']},{key:'cdn|GET|media|/v/{id}',host:'cdn.example',category:'media-segment',pathPattern:'/v/{id}',occurrences:5,captureCount:2,statuses:{200:5},evidenceRefs:['req2']}],playlistPatterns:[{key:'hls',playlistKind:'master',captureCount:2,evidenceRefs:['res1']}],evidenceRefs:['req1','res1'],changeSummary:{changed:true,newPatterns:['api|GET|resolver|/v2/resolve'],removedPatterns:['old|GET|api|/legacy'],statusChanges:[{key:'api|GET|resolver|/resolve',statuses:['403']}],newPlaylistPatterns:['hls-new']}},
 reliability:{rating:'developing',label:'developing',confidence:'medium',score:82,metrics:{passed:4,failed:1,validationCoverage:80},playlistScopes:[{playlistId:'pl-1',sessionId:'s-current',status:'in-progress'}],evidenceRefs:['fail-ref']},
 diagnostics:{status:'diagnoses-available',findings:[{type:'playlist-retrieval-failure',confidence:'confirmed',severity:'high',title:'Playlist retrieval failed',playlistId:'pl-1',sessionId:'s-current',evidenceRefs:['fail-ref'],nextTest:'Capture the exact playlist response.'},{type:'request-context-suspected',confidence:'likely',severity:'medium',title:'HTTP 403 observed',playlistId:'pl-1',sessionId:'s-current',evidenceRefs:['req403'],nextTest:'Compare redacted request context.'}],evidenceRefs:['fail-ref','req403']},
 recovery:{summary:{totalAttempts:1,open:0,verifiedImprovements:1,notRecovered:0,needsFollowUp:0},playbook:[{diagnosisType:'playlist-retrieval-failure',verifiedImprovements:1}],attempts:[{id:'ra1',status:'verified-improvement',playlistId:'pl-2',evidenceRefs:['before','after']}]},
 candidate:{status:'candidate-ready',promotionStatus:'blocked-unverified',confidence:'medium',unknowns:['Authentication behavior is unverified.'],evidenceRefs:['req1']}
};
var result=Knowledge.derive(records,provider,inputs);
var capabilitySession=Contracts.createRecord('analysis',{analysisType:'stx-provider-regression-session-v1',providerId:provider.id,playlistId:'pl-cap',startedAt:'2026-12-03T00:00:00.000Z',steps:[
 {checkId:'fresh-resolution',status:'passed',evidenceRefs:['resolve-proof']},
 {checkId:'auth-context',status:'failed',evidenceRefs:['auth-fail']},
 {checkId:'playlist-retrieval',status:'passed',evidenceRefs:['hls-proof']},
 {checkId:'media-delivery',status:'passed',evidenceRefs:['segment-proof']},
 {checkId:'subtitle-delivery',status:'not-started',evidenceRefs:[]},
 {checkId:'playback-resilience',status:'not-started',evidenceRefs:[]}
]},{id:'s-cap',createdAt:'2026-12-03T00:00:00.000Z'});
var capPlayback=Contracts.createRecord('playback-session',{providerId:provider.id,playlistId:'pl-cap',events:[{name:'seeked'}]},{id:'playback-cap'});
var caps=Knowledge.deriveCapabilities([provider,capabilitySession,capPlayback],provider.id,[capabilitySession]);
function capability(id){return caps.capabilities.filter(function(x){return x.id===id;})[0];}
assert.strictEqual(capability('source-resolution').status,'verified','successful resolution evidence verifies source resolution');
assert.strictEqual(capability('authentication-context').status,'failed','explicit failed validation is preserved');
assert.strictEqual(capability('hls').status,'verified','playlist parser validation verifies HLS for its playlist');
assert.strictEqual(capability('dash').status,'unknown','absence of DASH evidence never claims DASH is unsupported');
assert.strictEqual(capability('media-delivery').status,'verified','media delivery follows explicit playlist-scoped regression evidence');
assert.strictEqual(capability('subtitles').status,'untested','planned but untested subtitle capability stays untested');
assert.strictEqual(capability('seeking').status,'verified','explicit seeked event verifies seeking');
assert.strictEqual(capability('quality-switching').status,'untested','missing quality-switch event is not a failure');
assert.strictEqual(capability('recovery').status,'untested','missing recovery event is not a failure');
assert.ok(capability('hls').evidenceRefs.indexOf('hls-proof')!==-1,'capability evidence references are retained');
assert.strictEqual(capability('hls').playlistScopes[0].playlistId,'pl-cap','capability proof retains exact playlist scope');
assert.strictEqual(result.providerId,provider.id);
assert.strictEqual(result.learning.endpointPatternCount,2);
assert.strictEqual(result.behaviour.httpOutcomes.observedRequests,13,'HTTP response outcomes are aggregated from observed endpoint statuses');
assert.strictEqual(result.behaviour.httpOutcomes.successRate,92,'HTTP success rate is explicitly limited to captured 2xx responses');
assert.strictEqual(result.behaviour.changeSummary.newPatterns,1);
assert.strictEqual(result.behaviour.changeSummary.notObservedPatterns,1);
assert.strictEqual(result.behaviour.changeSummary.riskyStatusChanges,1,'newly observed 4xx/5xx status changes are surfaced');
assert.ok(result.recommendations.some(function(x){return x.type==='new-http-error-pattern'&&x.priority==='high'&&x.evidenceRefs.indexOf('req1')!==-1;}),'behaviour alerts link back to the endpoint request evidence');
assert.strictEqual(result.behaviour.topEndpoints[0].clientErrors,1);
assert.strictEqual(result.behaviour.httpOutcomes.interpretation.indexOf('not establish')!==-1,true,'HTTP success is not presented as playback success');

assert.strictEqual(result.reliability.score,82);
assert.strictEqual(result.diagnostics.confirmed,1);
assert.strictEqual(result.recovery.summary.verifiedImprovements,1);
assert.strictEqual(result.validation.playlists.length,1);
assert.ok(result.recommendations.some(function(x){return x.priority==='critical'&&x.playlistId==='pl-1'&&x.checkId==='playlist-retrieval';}));
assert.ok(result.recommendations.some(function(x){return x.priority==='high'&&x.playlistId==='pl-1';}));
assert.ok(result.unresolved.some(function(x){return x.type==='candidate-unknown';}));
assert.strictEqual(result.operatingRules.rawEvidenceDuplicated,false);
assert.strictEqual(result.candidate.stage,'candidate-ready-awaiting-regression-proof');
var saved=[],events=[],sourceRecords=[];
var repo={openWorkspace:function(){return Promise.resolve({records:[provider,current].concat(sourceRecords,saved)});},saveRecord:function(record){var i=saved.findIndex(function(x){return x.id===record.id;});if(i>=0)saved[i]=record;else saved.push(record);return Promise.resolve(record);},appendEvent:function(event){events.push(event);return Promise.resolve(event);}};
Knowledge.build(repo,'w1',provider.id).then(function(first){assert.strictEqual(first.status,'built');assert.strictEqual(first.data.analysisType,'stx-provider-knowledge-v1');return Knowledge.build(repo,'w1',provider.id);}).then(function(second){assert.strictEqual(second.status,'unchanged');assert.strictEqual(second.data.freshness.status,'initialized');assert.strictEqual(saved.length,1);assert.strictEqual(events.length,1);sourceRecords.push(Contracts.createRecord('analysis',{analysisType:'stx-provider-learning-v1',providerId:provider.id,fingerprint:'new-learning-state',requestCount:1,patterns:[],playlistPatterns:[],evidenceRefs:[]},{id:'learning-new',createdAt:'2026-12-02T00:00:00.000Z'}));return Knowledge.build(repo,'w1',provider.id);}).then(function(third){assert.strictEqual(third.status,'updated');assert.strictEqual(third.data.freshness.status,'refreshed');assert.ok(third.data.freshness.changedSources.indexOf('learning')!==-1);assert.strictEqual(saved.length,1);assert.strictEqual(events.length,2);console.log('STX provider knowledge tests passed.');}).catch(function(error){console.error(error);process.exitCode=1;});
