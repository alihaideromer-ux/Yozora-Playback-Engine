'use strict';
var assert=require('assert');
var Session=require('../preview/stx-provider-regression-session');
var calls=[],repo={openWorkspace:function(){return Promise.resolve({records:[
 {kind:'analysis',id:'candidate',data:{analysisType:'stx-provider-adapter-candidate-v1',providerId:'p1',blueprintId:'blueprint'}},
 {kind:'analysis',id:'plan',data:{analysisType:'stx-provider-regression-plan-v1',providerId:'p1',checks:[{id:'fresh-resolution',title:'Fresh resolution'}]}},
 {kind:'analysis',id:'blueprint',data:{analysisType:'stx-provider-blueprint-v1',playlistId:'pl1'}}
]});},saveRecord:function(r){calls.push(r);return Promise.resolve(r);},appendEvent:function(e){calls.push(e);return Promise.resolve(e);}};
Session.start(repo,'ws1','p1').then(function(result){
 assert.strictEqual(result.status,'started');
 assert.strictEqual(result.session.data.status,'in-progress');
 assert.strictEqual(result.session.data.steps.length,6);
 assert.ok(result.session.data.steps.every(function(s){return s.status==='not-started';}));
 assert.strictEqual(result.session.data.safety.manualAttemptIsNotPass,true);
 console.log('STX provider regression session tests passed.');
}).catch(function(error){console.error(error);process.exitCode=1;});
