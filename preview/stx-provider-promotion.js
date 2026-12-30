(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');module.exports=factory(Contracts);}
else root.STXProviderPromotion=factory(root.STXContracts);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function unique(v){var seen={};return v.filter(function(x){if(!x||seen[x])return false;seen[x]=true;return true;});}
function safePattern(p){return {host:String(p.host||''),method:String(p.method||'GET'),category:String(p.category||'unknown'),pathPattern:String(p.pathPattern||'/'),occurrences:Number(p.occurrences)||0,captureCount:Number(p.captureCount)||0,episodeCount:Number(p.episodeCount)||0,statuses:p.statuses||{},confidence:String(p.confidence||'low'),repeatability:String(p.repeatability||'single-observation'),evidenceRefs:unique(arr(p.evidenceRefs))};}
function derive(provider,learning,blueprint,regressionProof){
 var patterns=arr(learning&&learning.patterns).map(safePattern),playlists=arr(learning&&learning.playlistPatterns),resolvers=patterns.filter(function(p){return p.category==='resolver';}),manifests=patterns.filter(function(p){return p.category==='playlist';}),subtitles=patterns.filter(function(p){return p.category==='subtitle';}),segments=patterns.filter(function(p){return p.category==='media-segment';}),keys=patterns.filter(function(p){return p.category==='encryption-key';});
 var resolver=resolvers.slice().sort(function(a,b){return b.captureCount-a.captureCount||b.occurrences-a.occurrences;})[0]||null;
 var manifest=manifests.slice().sort(function(a,b){return b.captureCount-a.captureCount||b.occurrences-a.occurrences;})[0]||null;
 var captureCount=Number(learning&&learning.captureCount)||0,episodeCount=Number(learning&&learning.episodeCount)||0;
 var gates=[
  {id:'resolver-observed',label:'Resolver endpoint identified',passed:!!resolver,evidenceRefs:resolver?resolver.evidenceRefs:[]},
  {id:'resolver-repeatable',label:'Resolver repeated across at least two captures and episodes',passed:!!resolver&&resolver.captureCount>=2&&resolver.episodeCount>=2,evidenceRefs:resolver?resolver.evidenceRefs:[]},
  {id:'playlist-observed',label:'Playlist endpoint identified',passed:!!manifest,evidenceRefs:manifest?manifest.evidenceRefs:[]},
  {id:'playlist-repeatable',label:'Playlist repeated across at least two captures and episodes',passed:!!manifest&&manifest.captureCount>=2&&manifest.episodeCount>=2,evidenceRefs:manifest?manifest.evidenceRefs:[]},
  {id:'multi-episode',label:'Provider evidence spans at least two episodes',passed:episodeCount>=2,evidenceRefs:arr(learning&&learning.evidenceRefs)}
 ];
 var ready=gates.every(function(g){return g.passed;});
 var verified=!!(regressionProof&&regressionProof.valid===true&&blueprint&&blueprint.data&&blueprint.data.status==='verified'&&!blueprint.data.synthetic);
 var evidenceRefs=unique(gates.reduce(function(all,g){return all.concat(g.evidenceRefs);},[]).concat(arr(blueprint&&blueprint.data&&blueprint.data.evidenceRefs)));
 var unknowns=[];
 if(!subtitles.length)unknowns.push('Subtitle discovery and language mapping are not established.');
 if(!segments.length)unknowns.push('Media segment delivery behavior is not established.');
 if(!keys.length)unknowns.push('Encryption-key handling is not established.');
 unknowns.push('Authentication header/cookie requirements and safe refresh behavior require controlled validation.');
 unknowns.push('Proxy compatibility, referer/origin requirements and source expiry are not established by endpoint patterns alone.');
 var spec={
  contract:'yozora-provider-adapter-candidate',version:1,providerKey:String(provider.data.providerKey||''),providerName:String(provider.data.name||provider.data.providerKey||'Unknown provider'),
  sourceShape:{url:'resolver-result-required',provider:String(provider.data.name||provider.data.providerKey||''),referer:'unverified',proxyBase:'unverified',subtitles:subtitles.map(function(p){return {host:p.host,pathPattern:p.pathPattern,evidenceRefs:p.evidenceRefs};})},
  resolver:resolver?{host:resolver.host,method:resolver.method,pathPattern:resolver.pathPattern,evidenceRefs:resolver.evidenceRefs}:null,
  playlist:manifest?{host:manifest.host,method:manifest.method,pathPattern:manifest.pathPattern,observedPatterns:playlists.map(function(p){return {playlistKind:p.playlistKind,variantMode:p.variantMode,encryptionMethods:arr(p.encryptionMethods),renditionTypes:arr(p.renditionTypes),captureCount:Number(p.captureCount)||0,episodeCount:Number(p.episodeCount)||0,evidenceRefs:arr(p.evidenceRefs)};})}:null,
  deliverySignals:{segmentPatterns:segments.map(function(p){return {host:p.host,pathPattern:p.pathPattern,statuses:p.statuses,evidenceRefs:p.evidenceRefs};}),keyPatterns:keys.map(function(p){return {host:p.host,pathPattern:p.pathPattern,evidenceRefs:p.evidenceRefs};})}
 };
 return {status:ready?'candidate-ready':'insufficient-evidence',promotionStatus:verified?'regression-verified':'blocked-unverified',confidence:ready?'medium':'low',regressionProof:verified?{runId:regressionProof.run.id,playlistId:regressionProof.playlist.id,passed:regressionProof.summary.passed,failed:regressionProof.summary.failed,pending:regressionProof.summary.pending}:null,providerId:provider.id,providerKey:provider.data.providerKey,learningId:learning&&learning.id||null,blueprintId:blueprint&&blueprint.id||null,readiness:{captureCount:captureCount,episodeCount:episodeCount,gates:gates,passed:gates.filter(function(g){return g.passed;}).length,total:gates.length},spec:spec,unknowns:unknowns,evidenceRefs:evidenceRefs,synthetic:!!(learning&&learning.data&&learning.data.synthetic||blueprint&&blueprint.data&&blueprint.data.synthetic)};
}
function build(repository,workspaceId,providerId){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecord!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),provider=records.filter(function(r){return r.kind==='provider'&&r.id===providerId;})[0];
  if(!provider)throw new Error('Provider profile not found.');
  var learning=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-learning-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));})[0]||null;
  var blueprints=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-blueprint-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));});
  var blueprint=blueprints.filter(function(item){return item.data&&item.data.status==='verified'&&!item.data.synthetic;})[0]||blueprints[0]||null;
  if(!learning)return {status:'needs-learning',provider:provider,candidate:null,message:'Capture provider traffic and build cross-capture learning first.'};
  var regressionProof=null;
  if(blueprint&&blueprint.data&&blueprint.data.status==='verified'&&!blueprint.data.synthetic&&blueprint.data.regressionRunId){
   var run=records.filter(function(r){return r.kind==='analysis'&&r.id===blueprint.data.regressionRunId&&r.data&&r.data.analysisType==='stx-regression-run';})[0]||null;
   var playlist=records.filter(function(r){return r.kind==='playlist'&&r.id===blueprint.data.playlistId;})[0]||null;
   var summary=run&&run.data.result&&run.data.result.summary;
   var valid=!!(run&&playlist&&!playlist.data.synthetic&&run.data.synthetic!==true&&run.data.status==='complete'&&summary&&Number(summary.passed)>0&&Number(summary.failed)===0&&Number(summary.pending)===0&&(!run.data.providerId||run.data.providerId===providerId));
   if(valid)regressionProof={valid:true,run:run,playlist:playlist,summary:summary};
  }
  var data=derive(provider,learning.data?Object.assign({id:learning.id},learning.data):learning,blueprint,regressionProof);
  data.workspaceId=workspaceId;data.analysisType='stx-provider-adapter-candidate-v1';data.candidateVersion=1;
  data.fingerprint=JSON.stringify({status:data.status,promotionStatus:data.promotionStatus,spec:data.spec,unknowns:data.unknowns,evidenceRefs:data.evidenceRefs,blueprintId:data.blueprintId});
  var prior=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType===data.analysisType&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));})[0]||null;
  if(prior&&prior.data.fingerprint===data.fingerprint)return {status:'unchanged',provider:provider,learning:learning,blueprint:blueprint,candidate:prior,data:prior.data};
  var candidate=Contracts.createRecord('analysis',data,{id:prior&&prior.id,createdAt:prior&&prior.createdAt});
  return repository.saveRecord(candidate).then(function(saved){
   var event=typeof repository.appendEvent==='function'?Contracts.createEvent('provider.adapter-candidate-updated',{candidateId:saved.id,status:data.status,promotionStatus:data.promotionStatus,passedGates:data.readiness.passed,totalGates:data.readiness.total,evidenceCount:data.evidenceRefs.length,fingerprint:data.fingerprint},{workspaceId:workspaceId,providerId:providerId,producer:{runtime:'lab',module:'stx-provider-promotion',version:'1'}}):null;
   return Promise.resolve(event&&repository.appendEvent(event)).then(function(){return {status:prior?'updated':'built',provider:provider,learning:learning,blueprint:blueprint,candidate:saved,data:saved.data};});
  });
 });
}
return {derive:derive,build:build};
});
