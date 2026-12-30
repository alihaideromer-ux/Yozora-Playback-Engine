'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Recovery=require('../preview/stx-provider-recovery');
var provider='prv_test';
function session(id,playlist,status,refs,startedAt){return Contracts.createRecord('analysis',{analysisType:'stx-provider-regression-session-v1',providerId:provider,playlistId:playlist,startedAt:startedAt,steps:[{checkId:'playlist-retrieval',status:status,evidenceRefs:refs}]},{id:id,createdAt:startedAt});}
var before=session('s-before','pl-1','failed',['before-ref'],'2026-01-01T00:00:00.000Z');
var after=session('s-after','pl-1','passed',['after-ref'],'2026-01-02T00:00:00.000Z');
var cross=session('s-cross','pl-2','passed',['cross-ref'],'2026-01-03T00:00:00.000Z');
var attempt=Contracts.createRecord('analysis',{analysisType:'stx-provider-recovery-attempt-v1',providerId:provider,playlistId:'pl-1',checkId:'playlist-retrieval',diagnosisType:'playlist-retrieval-failure'});
var result=Recovery.evaluate(attempt,before,after);
assert.strictEqual(result.status,'verified-improvement');
assert.deepStrictEqual(result.beforeEvidenceRefs,['before-ref']);
assert.deepStrictEqual(result.afterEvidenceRefs,['after-ref']);
assert.strictEqual(Recovery.evaluate(attempt,before,cross).status,'not-comparable');
assert.strictEqual(Recovery.evaluate(attempt,after,before).status,'needs-follow-up');
assert.strictEqual(Recovery.evaluate(attempt,before,session('s-fail','pl-1','failed',['fail-ref'],'2026-01-04T00:00:00.000Z')).status,'not-recovered');
assert.strictEqual(Recovery.evaluate(attempt,session('s-unverified','pl-1','failed',[],'2026-01-01T00:00:00.000Z'),after).status,'baseline-unverified');
var saved=[],events=[],startedAttemptId=null;
var followup=null;var repo={openWorkspace:function(){return Promise.resolve({records:[before].concat(followup?[followup]:[]).concat(saved)});},saveRecord:function(record){var i=saved.findIndex(function(x){return x.id===record.id;});if(i>=0)saved[i]=record;else saved.push(record);return Promise.resolve(record);},appendEvent:function(event){events.push(event);return Promise.resolve(event);}};
Recovery.start(repo,'w1',provider,{type:'playlist-retrieval-failure',title:'Playlist failed',playlistId:'pl-1',sessionId:'s-before',evidenceRefs:['before-ref'],nextTest:'Inspect exact response.'},'Retested playlist with updated headers').then(function(started){
 assert.strictEqual(started.status,'created');
 startedAttemptId=started.attempt.id;
 return Recovery.start(repo,'w1',provider,{type:'playlist-retrieval-failure',title:'Playlist failed',playlistId:'pl-1',sessionId:'s-before',evidenceRefs:['before-ref'],nextTest:'Inspect exact response.'},'Retested playlist with updated headers');
}).then(function(duplicate){
 assert.strictEqual(duplicate.status,'unchanged');
 assert.strictEqual(saved.length,1);
 assert.strictEqual(events.length,1);
 followup=session('s-after-runtime','pl-1','passed',['after-ref'],new Date(Date.now()+1000).toISOString());
 return Recovery.evaluateLatest(repo,'w1',startedAttemptId);
}).then(function(evaluated){
 assert.strictEqual(evaluated.data.status,'verified-improvement');
 return Recovery.build(repo,'w1',provider);
}).then(function(playbook){
 assert.strictEqual(playbook.data.summary.verifiedImprovements,1);
 assert.strictEqual(playbook.data.playbook.length,1);
 console.log('STX provider recovery tests passed.');
}).catch(function(error){console.error(error);process.exitCode=1;});
