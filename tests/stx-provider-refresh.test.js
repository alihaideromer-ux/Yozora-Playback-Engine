'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');
var Refresh=require('../preview/stx-provider-refresh');
function fixture(sharedLeases){
 var records=[],events=[],calls=[],leases=sharedLeases||{};
 var repository={
  openWorkspace:function(workspaceId){return Promise.resolve({records:records.filter(function(r){return r.data&&r.data.workspaceId===workspaceId;})});},
  listEvents:function(){return Promise.resolve(events.slice());},
  appendEvent:function(event){events.push(event);return Promise.resolve(event);},
  acquireKnowledgeRefreshLease:function(workspaceId,providerId,ownerId,ttlMs){
   var key='provider-knowledge|'+workspaceId+'|'+providerId,now=Date.now(),current=leases[key];
   if(!current||current.expiresAt<=now||current.ownerId===ownerId)leases[key]={ownerId:ownerId,expiresAt:now+ttlMs};
   return Promise.resolve({acquired:!!(leases[key]&&leases[key].ownerId===ownerId),leaseKey:key,ownerId:ownerId,expiresAt:leases[key]&&leases[key].expiresAt});
  },
  renewKnowledgeRefreshLease:function(lease,ttlMs){
   var current=leases[lease.leaseKey];
   if(!current||current.ownerId!==lease.ownerId||current.expiresAt<=Date.now())return Promise.resolve(false);
   current.expiresAt=Date.now()+ttlMs;return Promise.resolve(true);
  },
  releaseKnowledgeRefreshLease:function(lease){var current=leases[lease.leaseKey];if(current&&current.ownerId===lease.ownerId)delete leases[lease.leaseKey];return Promise.resolve();},
  _events:events,_calls:calls,_records:records
 };
 return repository;
}
function modules(calls,failAt,gate){
 var result={};
 ['learning','promotion','testPlan','evidenceCollector','reliability','diagnostics','recovery','knowledge'].forEach(function(name){
  result[name]={build:function(repository,workspaceId,providerId){
   calls.push({name:name,workspaceId:workspaceId,providerId:providerId});
   if(failAt===name)return Promise.reject(new Error('stage failed: '+name));
   if(gate&&name==='learning')return gate.then(function(){return {status:'built'};});
   if(name==='knowledge'){var saved=Contracts.createRecord('analysis',{workspaceId:workspaceId,providerId:providerId,analysisType:'stx-provider-knowledge-v1',fingerprint:'fp-1'},{id:'knowledge-1'});repository._records.push(saved);return Promise.resolve({status:'built',report:saved,data:saved.data});}
   return Promise.resolve({status:'built'});
  }};
 });
 return result;
}
function dirty(repo,workspaceId,providerId,id){
 var event=Contracts.createEvent('provider.knowledge-refresh-needed',{reason:'test',sourceRecordId:id},{workspaceId:workspaceId,providerId:providerId});
 repo._events.push(event);return event;
}
async function run(){
 var repo=fixture(),calls=[],event=dirty(repo,'w1','p1','request-1');
 var first=await Refresh.refresh(repo,'w1','p1',modules(calls));
 assert.strictEqual(first.status,'refreshed');
 assert.deepStrictEqual(first.sourceEventIds,[event.eventId]);
 assert.deepStrictEqual(calls.map(function(x){return x.name;}),['learning','promotion','testPlan','evidenceCollector','reliability','diagnostics','recovery','knowledge']);
 var completed=repo._events.filter(function(x){return x.kind==='provider.knowledge-refresh-completed';});
 assert.strictEqual(completed.length,1);
 assert.deepStrictEqual(completed[0].payload.sourceEventIds,[event.eventId]);
 var second=await Refresh.refresh(repo,'w1','p1',modules(calls));
 assert.strictEqual(second.status,'current','consumed dirty events do not trigger another pipeline');

 var failureRepo=fixture(),failedEvent=dirty(failureRepo,'w2','p2','resource-1');
 await assert.rejects(Refresh.refresh(failureRepo,'w2','p2',modules([], 'diagnostics')),/stage failed/);
 assert.strictEqual(failureRepo._events.filter(function(x){return x.kind==='provider.knowledge-refresh-completed';}).length,0,'failed builds never emit completion');
 assert.strictEqual((await Refresh.eventsFor(failureRepo,'w2','p2')).pending.length,1,'failed builds leave the dirty event pending');
 assert.strictEqual(failedEvent.providerId,'p2');

 var lockRepo=fixture(),lockEvent=dirty(lockRepo,'w3','p3','request-2'),release;
 var gate=new Promise(function(resolve){release=resolve;}),lockCalls=[],lockModules=modules(lockCalls,null,gate);
 var a=Refresh.refresh(lockRepo,'w3','p3',lockModules),b=Refresh.refresh(lockRepo,'w3','p3',lockModules);
 assert.strictEqual(a,b,'same provider scope shares one in-flight refresh promise');
 release();
 var pair=await Promise.all([a,b]);
 assert.strictEqual(pair[0].status,'refreshed');
 assert.strictEqual(lockCalls.filter(function(x){return x.name==='learning';}).length,1,'duplicate trigger does not launch concurrent builds');

 var sharedLeases={},tabRepoA=fixture(sharedLeases),tabRepoB=fixture(sharedLeases);
 var tabEvent=dirty(tabRepoA,'w5','p5','request-tab'),tabCalls=[],tabRelease;
 var tabGate=new Promise(function(resolve){tabRelease=resolve;}),tabModules=modules(tabCalls,null,tabGate);
 var tabA=Refresh.createCoordinator(),tabB=Refresh.createCoordinator();
 var tabRunA=tabA.refresh(tabRepoA,'w5','p5',tabModules);
 var tabRunB=await tabB.refresh(tabRepoB,'w5','p5',modules([],null));
 assert.strictEqual(tabRunB.status,'busy','a second tab is denied while another tab owns the persistent lease');
 assert.strictEqual(tabCalls.filter(function(x){return x.name==='learning';}).length,1,'the second tab does not start a competing build');
 tabRelease();
 assert.strictEqual((await tabRunA).status,'refreshed');
 assert.strictEqual(tabEvent.providerId,'p5');

 var isolatedRepo=fixture(),p1=dirty(isolatedRepo,'w4','p1','r1'),p2=dirty(isolatedRepo,'w4','p2','r2'),isolatedCalls=[];
 await Refresh.refresh(isolatedRepo,'w4','p1',modules(isolatedCalls));
 var p1Complete=isolatedRepo._events.filter(function(x){return x.kind==='provider.knowledge-refresh-completed'&&x.providerId==='p1';})[0];
 assert.deepStrictEqual(p1Complete.payload.sourceEventIds,[p1.eventId]);
 assert.strictEqual(isolatedRepo._events.filter(function(x){return x.kind==='provider.knowledge-refresh-completed'&&x.providerId==='p2';}).length,0,'another provider in the same workspace is not consumed');
 assert.strictEqual(p2.providerId,'p2');
 console.log('STX provider refresh orchestration tests passed.');
}
run().catch(function(error){console.error(error);process.exitCode=1;});
