'use strict';
var assert=require('assert');
var Report=require('../preview/stx-provider-regression-report');
function session(id,playlist,steps){return {kind:'analysis',id:id,data:{analysisType:'stx-provider-regression-session-v1',providerId:'p1',playlistId:playlist,startedAt:id,steps:steps}};}
var prior=session('s1','pl1',[{checkId:'resolve',title:'Resolve',status:'passed',evidenceRefs:['r1']},{checkId:'media',status:'failed',evidenceRefs:['r2']}]);
var current=session('s2','pl1',[{checkId:'resolve',title:'Resolve',status:'failed',evidenceRefs:['r1','r3']},{checkId:'media',status:'passed',evidenceRefs:['r2','r4']}]);
var compared=Report.compare(current,prior);
assert.strictEqual(compared.status,'compared');
assert.strictEqual(compared.summary.regressed,1);
assert.strictEqual(compared.summary.recovered,1);
assert.deepStrictEqual(compared.newEvidenceRefs,['r3','r4']);
assert.strictEqual(compared.findings.filter(function(f){return f.change==='regressed';})[0].checkId,'resolve');
assert.strictEqual(compared.findings.filter(function(f){return f.change==='recovered';})[0].checkId,'media');
var first=Report.compare(current,null);
assert.strictEqual(first.status,'first-session');
assert.strictEqual(first.providerId,'p1');
assert.strictEqual(first.comparable,false);
var mismatch=Report.compare(current,session('s0','different-playlist',[]));
assert.strictEqual(mismatch.status,'not-comparable');
assert.strictEqual(mismatch.reason,'playlist-mismatch');
var stable=Report.compare(current,session('s0','pl1',[{checkId:'resolve',status:'failed',evidenceRefs:['r1']},{checkId:'media',status:'passed',evidenceRefs:['r2']}]));
assert.strictEqual(stable.summary.regressed,0);
assert.strictEqual(stable.summary.recovered,0);
var saved=[],events=[];
var repo={openWorkspace:function(){return Promise.resolve({records:[prior,current].concat(saved)});},saveRecord:function(record){var index=saved.findIndex(function(x){return x.id===record.id;});if(index>=0)saved[index]=record;else saved.push(record);return Promise.resolve(record);},appendEvent:function(event){events.push(event);return Promise.resolve(event);}};
Report.build(repo,'ws1','s2').then(function(firstBuild){
 assert.strictEqual(firstBuild.status,'created');
 assert.strictEqual(firstBuild.data.summary.regressed,1);
 return Report.build(repo,'ws1','s2');
}).then(function(secondBuild){
 assert.strictEqual(secondBuild.status,'unchanged');
 assert.strictEqual(saved.length,1,'Unchanged report must not create a duplicate record');
 assert.strictEqual(events.length,1,'Unchanged report must not append a duplicate event');
 console.log('STX provider regression report tests passed.');
}).catch(function(error){console.error(error);process.exitCode=1;});
