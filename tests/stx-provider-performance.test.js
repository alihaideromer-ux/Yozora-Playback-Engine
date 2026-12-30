'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Performance=require('../preview/stx-provider-performance');
var alpha=Contracts.createRecord('provider',{providerKey:'alpha',name:'Alpha'});
var beta=Contracts.createRecord('provider',{providerKey:'beta',name:'Beta'});
function resolution(provider,playlist,ok,createdAt,synthetic){
 return Contracts.createRecord('request',{providerId:provider.id,playlistId:playlist,evidenceType:'provider-source-resolution',ok:ok,synthetic:synthetic===true},{createdAt:createdAt});
}
function session(provider,playlist,events,createdAt,synthetic){
 return Contracts.createRecord('playback-session',{providerId:provider.id,playlistId:playlist,events:events,synthetic:synthetic===true},{createdAt:createdAt});
}
var records=[alpha,beta,
 resolution(alpha,'pl-1',true,'2026-12-28T10:00:00.000Z'),
 resolution(alpha,'pl-1',false,'2026-12-28T11:00:00.000Z'),
 resolution(alpha,'pl-1',null,'2026-12-29T10:00:00.000Z'),
 session(alpha,'pl-1',[{name:'playback-started'},{name:'canplay'},{name:'playback-recovered'},{name:'seeked'},{name:'quality-switched'},{name:'playback-error'}],'2026-12-29T12:00:00.000Z'),
 resolution(alpha,'pl-2',true,'2026-12-29T13:00:00.000Z'),
 session(alpha,'pl-2',[],'2026-12-29T14:00:00.000Z'),
 resolution(beta,'pl-1',true,'2026-12-30T10:00:00.000Z'),
 resolution(alpha,'pl-1',true,'2026-12-30T10:00:00.000Z',true),
 session(alpha,'pl-1',[{name:'playback-started'}],'2026-12-30T11:00:00.000Z',true)];
var result=Performance.historicalPerformance(records);
assert.strictEqual(result.scopes.length,3,'provider and playlist identities are both part of the scope');
var a1=result.scopes.filter(function(x){return x.providerId===alpha.id&&x.playlistId==='pl-1';})[0];
var a2=result.scopes.filter(function(x){return x.providerId===alpha.id&&x.playlistId==='pl-2';})[0];
var b1=result.scopes.filter(function(x){return x.providerId===beta.id&&x.playlistId==='pl-1';})[0];
assert.strictEqual(a1.resolutionAttempts,3);
assert.strictEqual(a1.resolutionOutcomeCount,2);
assert.strictEqual(a1.resolutionSuccessRate,50,'unknown outcomes are excluded from the explicit-outcome denominator');
assert.strictEqual(a1.resolutionUnknown,1);
assert.strictEqual(a1.playbackSessions,1,'synthetic sessions are excluded');
assert.strictEqual(a1.playbackStartedSessions,1);
assert.strictEqual(a1.playbackStartRate,100);
assert.strictEqual(a1.recoveryEvents,1);
assert.strictEqual(a1.errorEvents,1);
assert.strictEqual(a2.resolutionSuccessRate,100);
assert.strictEqual(a2.playbackStartRate,0,'a recorded session without a start event is not counted as started');
assert.strictEqual(b1.resolutionSuccessRate,100,'same playlist ID under another provider stays separate');
var unknown=Performance.historicalPerformance([alpha,resolution(alpha,'unknown-only',null,'2026-12-30T12:00:00.000Z')]).scopes[0];
assert.strictEqual(unknown.resolutionSuccessRate,null,'no explicit outcomes means unavailable, not zero percent');
assert.strictEqual(unknown.playbackStartRate,null,'no recorded sessions means unavailable, not zero percent');
assert.ok(result.trend.some(function(x){return x.date==='2026-12-28'&&x.resolutionAttempts===2;}));
assert.ok(result.trend.some(function(x){return x.date==='2026-12-29'&&x.playbackSessions===2;}));
assert.strictEqual(Performance.historicalPerformance([]).empty,true);
assert.ok(result.method.indexOf('Recovery is shown as an event count')!==-1);
console.log('STX provider historical performance tests passed.');

var alphaOnly=Performance.filterPerformance(result,alpha.id,'');
assert.strictEqual(alphaOnly.scopes.length,2,'provider filter keeps only that provider');
assert.ok(alphaOnly.trend.some(function(x){return x.date==='2026-12-29'&&x.playbackSessions===2;}));
var onePlaylist=Performance.filterPerformance(result,alpha.id,'pl-1');
assert.strictEqual(onePlaylist.scopes.length,1,'playlist filter narrows to exact provider-playlist pair');
assert.strictEqual(onePlaylist.trend.reduce(function(n,x){return n+x.playbackSessions;},0),1);
assert.strictEqual(Performance.filterPerformance(result,'missing-provider','').empty,true);

var periodRecords=[alpha,
 resolution(alpha,'period-1',false,'2026-11-28T10:00:00.000Z'),
 resolution(alpha,'period-1',false,'2026-11-29T10:00:00.000Z'),
 resolution(alpha,'period-1',false,'2026-11-30T10:00:00.000Z'),
 resolution(alpha,'period-1',true,'2026-12-08T10:00:00.000Z'),
 resolution(alpha,'period-1',true,'2026-12-09T10:00:00.000Z'),
 resolution(alpha,'period-1',true,'2026-12-10T10:00:00.000Z'),
 resolution(alpha,'period-1',false,'2026-12-10T11:00:00.000Z',true),
 resolution(beta,'period-1',false,'2026-11-28T10:00:00.000Z'),
 resolution(beta,'period-1',false,'2026-11-29T10:00:00.000Z'),
 resolution(beta,'period-1',false,'2026-11-30T10:00:00.000Z')];
var periodResult=Performance.historicalPerformance(periodRecords);
var periodChanges=Performance.comparePerformancePeriods(periodResult,{windowDays:7,minSamples:3,thresholdPoints:10});
var alphaPeriod=periodChanges.scopes.filter(function(x){return x.providerId===alpha.id&&x.playlistId==='period-1';})[0];
assert.ok(alphaPeriod,'comparison retains exact provider + playlist scope');
assert.strictEqual(alphaPeriod.metrics[0].status,'improvement','explicit resolution rate improvement crosses configured threshold');
assert.strictEqual(alphaPeriod.metrics[0].previousSample,3);
assert.strictEqual(alphaPeriod.metrics[0].currentSample,3,'synthetic record is excluded from the current denominator');
assert.strictEqual(alphaPeriod.metrics[0].delta,100);
var betaPeriod=periodChanges.scopes.filter(function(x){return x.providerId===beta.id&&x.playlistId==='period-1';})[0];
assert.strictEqual(betaPeriod.metrics[0].status,'insufficient-evidence','missing current-window sample is not treated as deterioration');
var small=Performance.comparePerformancePeriods(Performance.historicalPerformance([alpha,resolution(alpha,'small',false,'2026-12-09T10:00:00.000Z'),resolution(alpha,'small',true,'2026-12-10T10:00:00.000Z')]),{minSamples:3});
assert.strictEqual(small.scopes[0].metrics[0].status,'insufficient-evidence','small samples remain unclassified');
console.log('STX performance period comparison tests passed.');