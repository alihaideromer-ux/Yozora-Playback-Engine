'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Diagnostics=require('../preview/stx-provider-diagnostics');
var provider=Contracts.createRecord('provider',{workspaceId:'w1',providerKey:'xanime',name:'Xanime'});
function session(id,playlist,steps){return Contracts.createRecord('analysis',{analysisType:'stx-provider-regression-session-v1',providerId:provider.id,playlistId:playlist,startedAt:id,steps:steps});}
var confirmed=session('2026-02-02','pl1',[{checkId:'playlist-retrieval',status:'failed',evidenceRefs:['resource-1']},{checkId:'auth-context',status:'attempted-needs-evidence',evidenceRefs:[]}]);
var stale=session('2026-02-01','pl1',[{checkId:'fresh-resolution',status:'failed',evidenceRefs:['stale-ref']}]);
var other=session('2026-02-03','pl2',[{checkId:'media-delivery',status:'passed',evidenceRefs:['media-ok']}]);
var forbidden=Contracts.createRecord('request',{workspaceId:'w1',providerId:provider.id,playlistId:'pl2',url:'https://cdn.example/seg.ts',status:403});
var scoped=Contracts.createRecord('request',{workspaceId:'w1',providerId:provider.id,playlistId:'pl1',url:'https://api.example/resolve',status:403});
var result=Diagnostics.derive([confirmed,stale,other,forbidden,scoped],provider);
assert.strictEqual(result.findings.length,2,'Only latest playlist session and same-playlist request signals are considered');
assert.ok(result.findings.some(function(f){return f.confidence==='confirmed'&&f.type==='playlist-retrieval-failure'&&f.evidenceRefs.indexOf('resource-1')!==-1;}));
assert.ok(result.findings.some(function(f){return f.confidence==='likely'&&f.type==='request-context-suspected';}));
assert.ok(!result.findings.some(function(f){return f.evidenceRefs.indexOf('stale-ref')!==-1;}));
assert.ok(!result.findings.some(function(f){return f.evidenceRefs.indexOf(forbidden.id)!==-1;}));
var noData=Diagnostics.derive([],provider);
assert.strictEqual(noData.status,'insufficient-evidence');
assert.strictEqual(noData.findings.length,0);
var saved=[],events=[];
var repo={openWorkspace:function(){return Promise.resolve({records:[provider,confirmed,scoped].concat(saved)});},saveRecord:function(record){var i=saved.findIndex(function(x){return x.id===record.id;});if(i>=0)saved[i]=record;else saved.push(record);return Promise.resolve(record);},appendEvent:function(event){events.push(event);return Promise.resolve(event);}};
Diagnostics.build(repo,'w1',provider.id).then(function(first){
 assert.strictEqual(first.status,'built');
 assert.strictEqual(first.data.analysisType,'stx-provider-diagnostics-v1');
 return Diagnostics.build(repo,'w1',provider.id);
}).then(function(second){
 assert.strictEqual(second.status,'unchanged');
 assert.strictEqual(saved.length,1);
 assert.strictEqual(events.length,1);
 console.log('STX provider diagnostics tests passed.');
}).catch(function(error){console.error(error);process.exitCode=1;});
