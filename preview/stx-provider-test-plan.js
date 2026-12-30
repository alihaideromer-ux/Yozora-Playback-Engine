(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');module.exports=factory(Contracts);}
else root.STXProviderTestPlan=factory(root.STXContracts);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function unique(v){var seen={};return v.filter(function(x){if(!x||seen[x])return false;seen[x]=true;return true;});}
var CHECKS=[
 {id:'fresh-resolution',title:'Fresh source resolution',goal:'Resolve a new episode source without relying on stale resolver output or expired credentials.',requires:['A real, non-synthetic provider-source-resolution request record','Timestamp and provider/playlist identity','Resolved source URL or safely redacted destination evidence'],pass:'A fresh resolution succeeds and is linked to this provider and playlist.'},
 {id:'auth-context',title:'Authentication and request context',goal:'Establish which headers, cookies, referer, origin, and token-refresh behavior are required.',requires:['Captured request metadata with sensitive values redacted','A controlled comparison of required versus omitted context','Evidence that secrets are not persisted in clear text'],pass:'Required context is identified and replayed safely; no credential values are exposed.'},
 {id:'playlist-retrieval',title:'Playlist retrieval and parsing',goal:'Fetch the resolved playlist and parse its master/media structure.',requires:['Successful playlist response record','Stored or captured playlist body / parsed playlist analysis','Evidence linked to the same resolved source'],pass:'Playlist retrieval succeeds and parser output matches the observed playlist.'},
 {id:'media-delivery',title:'Segment and encryption-key delivery',goal:'Verify declared media segments and, where applicable, encryption-key requests.',requires:['Playlist-declared segment references','Matching successful segment request/response evidence','Key request evidence when encryption is declared'],pass:'Required media resources are retrievable with correct authorization and proxy behavior.'},
 {id:'subtitle-delivery',title:'Subtitle discovery and delivery',goal:'Verify subtitle track discovery, language mapping, and subtitle resource retrieval.',requires:['Playlist subtitle rendition or resolver subtitle mapping','Subtitle resource response evidence','Language/format mapping evidence'],pass:'A subtitle track is discovered, retrieved, and mapped to the correct language.'},
 {id:'playback-resilience',title:'Playback, seek, reload, and quality recovery',goal:'Validate real browser playback behavior beyond successful source resolution.',requires:['Playback-started session event','Seeking and seeked events','Reload/recovery evidence (waiting then canplay or equivalent)','Confirmed quality-switched event when multiple variants exist'],pass:'Playback starts, seeks, recovers after reload/buffering, and switches quality when supported.'}
];
function derive(candidate){
 var candidateRecord=candidate&&candidate.data?candidate:null;
 candidate=candidate&&candidate.data||candidate||{};
 var spec=candidate.spec||{},resolver=spec.resolver||{},playlist=spec.playlist||{},delivery=spec.deliverySignals||{};
 var refs=unique(arr(candidate.evidenceRefs).concat(arr(resolver.evidenceRefs),arr(playlist.evidenceRefs)));
 var checks=CHECKS.map(function(def){
  var linked=[];
  if(def.id==='fresh-resolution')linked=arr(resolver.evidenceRefs);
  if(def.id==='playlist-retrieval')linked=arr(playlist.evidenceRefs);
  if(def.id==='media-delivery')linked=unique(arr(delivery.segmentPatterns).reduce(function(a,p){return a.concat(arr(p.evidenceRefs));},[]).concat(arr(delivery.keyPatterns).reduce(function(a,p){return a.concat(arr(p.evidenceRefs));},[])));
  if(def.id==='subtitle-delivery')linked=unique(arr(spec.sourceShape&&spec.sourceShape.subtitles).reduce(function(a,p){return a.concat(arr(p.evidenceRefs));},[]));
  return {id:def.id,title:def.title,goal:def.goal,status:'planned',evidenceRefs:linked,requirements:def.requires.slice(),passCriteria:def.pass,execution:'manual-evidence-required'};
 });
 return {planType:'stx-provider-regression-plan-v1',planVersion:1,providerId:candidate.providerId||null,providerKey:candidate.providerKey||spec.providerKey||null,candidateId:candidateRecord&&candidateRecord.id||candidate.id||null,candidateStatus:candidate.status||'unknown',promotionStatus:candidate.promotionStatus||'blocked-unverified',status:'planned-not-executed',checks:checks,summary:{total:checks.length,planned:checks.length,passed:0,failed:0,pending:checks.length},evidenceRefs:refs,safety:{executable:false,networkRequestsIssued:false,adapterActivated:false,rawEvidenceModified:false},notice:'This plan is a validation specification only. Planned checks are not passes; evidence must be collected and reviewed before any adapter promotion.'};
}
function build(repository,workspaceId,providerId){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecord!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),candidate=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-adapter-candidate-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));})[0]||null;
  if(!candidate)return {status:'needs-candidate',plan:null,message:'Build an evidence-gated adapter candidate first.'};
  var data=derive(candidate);data.workspaceId=workspaceId;data.providerId=providerId;
  data.fingerprint=JSON.stringify({candidateId:candidate.id,candidateFingerprint:candidate.data.fingerprint,checks:data.checks});
  var prior=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType===data.planType&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));})[0]||null;
  if(prior&&prior.data.fingerprint===data.fingerprint)return {status:'unchanged',candidate:candidate,plan:prior,data:prior.data};
  var plan=Contracts.createRecord('analysis',data,{id:prior&&prior.id,createdAt:prior&&prior.createdAt});
  return repository.saveRecord(plan).then(function(saved){
   var event=typeof repository.appendEvent==='function'?Contracts.createEvent('provider.regression-plan-updated',{planId:saved.id,candidateId:candidate.id,checkCount:data.checks.length,fingerprint:data.fingerprint},{workspaceId:workspaceId,providerId:providerId,producer:{runtime:'lab',module:'stx-provider-test-plan',version:'1'}}):null;
   return Promise.resolve(event&&repository.appendEvent(event)).then(function(){return {status:prior?'updated':'built',candidate:candidate,plan:saved,data:saved.data};});
  });
 });
}
return {derive:derive,build:build};
});
