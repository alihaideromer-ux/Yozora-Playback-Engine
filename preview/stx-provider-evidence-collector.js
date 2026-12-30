(function(root,factory){
'use strict';
var Contracts=null,Discovery=null,Inspector=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');Discovery=require('./stx-provider-discovery');Inspector=require('./playlist-inspector');module.exports=factory(Contracts,Discovery,Inspector);}
else root.STXProviderEvidenceCollector=factory(root.STXContracts,root.STXProviderDiscovery,root.YozoraPlaylistInspector);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts,Discovery,Inspector){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function unique(v){var seen={};return v.filter(function(x){if(!x||seen[x])return false;seen[x]=true;return true;});}
function successStatus(v){var n=Number(v);return n>=200&&n<300;}
function endpoint(value){try{var u=new URL(String(value||''));return u.origin.toLowerCase()+u.pathname;}catch(ignore){return String(value||'').split('?')[0].replace(/#.*$/,'');}}
function safeRecord(r){return !!r&&r.data&&r.data.synthetic!==true;}
function host(value){try{return new URL(String(value||'').indexOf('://')<0?'https://'+value:value).hostname.toLowerCase().replace(/^www\\./,'');}catch(ignore){return String(value||'').toLowerCase().replace(/^www\\./,'').split('/')[0];}}
function providerMatch(r,provider){
 var d=r&&r.data||{},p=provider.data||{},key=String(p.providerKey||'').toLowerCase();
 if(d.providerId===provider.id||!!key&&String(d.providerKey||'').toLowerCase()===key)return true;
 var aliases=arr(p.hostAliases).concat([p.name,p.providerKey]).filter(Boolean).map(host);
 return aliases.indexOf(host(d.url||d.providerKey||''))!==-1;
}
function classify(r){
 var d=r.data||{},url=String(d.url||d.location||'');
 return Discovery?Discovery.classifyEndpoint(url,{contentType:d.contentType||d.responseContentType}).category:'unknown';
}
function parsedPlaylist(resource){
 var body=String(resource&&resource.data&&resource.data.body||'');
 if(!/^#EXTM3U/m.test(body)||!Inspector||typeof Inspector.parse!=='function')return false;
 try{var parsed=Inspector.parse(body,String(resource.data.location||resource.data.url||'https://evidence.invalid/playlist.m3u8'));return !!parsed&&(['master','media'].indexOf(String(parsed.kind||'').toLowerCase())!==-1||arr(parsed.segments).length>0||arr(parsed.variants).length>0);}
 catch(ignore){return false;}
}
function check(id,status,refs,detail){return {id:id,status:status,evidenceRefs:unique(refs),observed:detail||'',review:'automatic-evidence-match'};}
function collect(records,plan,candidate,blueprint){
 records=arr(records);plan=plan&&plan.data||plan||{};candidate=candidate&&candidate.data||candidate||{};
 var providerId=plan.providerId,playlistId=blueprint&&blueprint.data&&blueprint.data.playlistId||candidate.regressionProof&&candidate.regressionProof.playlistId||null;
 var provider=records.filter(function(r){return r.kind==='provider'&&r.id===providerId;})[0]||{id:providerId,data:{providerKey:plan.providerKey}};
 var requests=records.filter(function(r){return r.kind==='request'&&r.data&&(!playlistId||r.data.playlistId===playlistId)&&providerMatch(r,provider)&&safeRecord(r);});
 var requestById={};requests.forEach(function(r){requestById[r.id]=r;});
 var resources=records.filter(function(r){return r.kind==='resource'&&r.data&&requestById[r.data.requestId]&&safeRecord(r);});
 var sessions=records.filter(function(r){return r.kind==='playback-session'&&r.data&&(!playlistId||r.data.playlistId===playlistId)&&r.data.providerId===providerId&&safeRecord(r);});
 var resolution=requests.filter(function(r){return r.data.evidenceType==='provider-source-resolution'&&r.data.ok===true;});
 var playlistResources=resources.filter(parsedPlaylist);
 var declared={segments:[],keys:[],subtitles:[]};
 playlistResources.forEach(function(resource){var base=resource.data.location||resource.data.url||'https://evidence.invalid/playlist.m3u8',parsed;try{parsed=Inspector.parse(resource.data.body,base);}catch(ignore){return;}arr(parsed.segments).forEach(function(x){declared.segments.push(endpoint(x.uri));});arr(parsed.keys).forEach(function(x){if(x.uri)declared.keys.push(endpoint(x.uri));});arr(parsed.renditions).forEach(function(x){if(x.uri&&String(x.type).toUpperCase()==='SUBTITLES')declared.subtitles.push(endpoint(x.uri));});});
 var segmentRequests=requests.filter(function(r){return classify(r)==='media-segment'&&successStatus(r.data.status)&&declared.segments.indexOf(endpoint(r.data.url||r.data.location))!==-1;});
 var keyRequests=requests.filter(function(r){return classify(r)==='encryption-key'&&successStatus(r.data.status)&&declared.keys.indexOf(endpoint(r.data.url||r.data.location))!==-1;});
 var subtitleRequests=requests.filter(function(r){return classify(r)==='subtitle'&&successStatus(r.data.status)&&declared.subtitles.indexOf(endpoint(r.data.url||r.data.location))!==-1;});
 var declaredSegments=arr(candidate.spec&&candidate.spec.deliverySignals&&candidate.spec.deliverySignals.segmentPatterns).length>0;
 var declaredKeys=arr(candidate.spec&&candidate.spec.deliverySignals&&candidate.spec.deliverySignals.keyPatterns).length>0;
 var declaredSubs=arr(candidate.spec&&candidate.spec.sourceShape&&candidate.spec.sourceShape.subtitles).length>0;
 var authProof=requests.filter(function(r){return r.data.evidenceType==='provider-auth-context-validation'&&r.data.ok===true;});
 var sessionEvents=sessions.reduce(function(all,s){return all.concat(arr(s.data.events).map(function(e){return {event:e,session:s};}));},[]);
 var started=sessionEvents.filter(function(x){return x.event.name==='playback-started';});
 var sought=sessionEvents.filter(function(x){return x.event.name==='seeked';});
 var recovered=sessionEvents.filter(function(x){return x.event.name==='canplay'||x.event.name==='playback-recovered';});
 var quality=sessionEvents.filter(function(x){return x.event.name==='quality-switched';});
 var checks=[
  check('fresh-resolution',resolution.length?'passed':'needs-evidence',resolution.map(function(r){return r.id;}),resolution.length+' successful non-synthetic source-resolution record(s)'),
  check('auth-context',authProof.length?'passed':'needs-evidence',authProof.map(function(r){return r.id;}),authProof.length?'Explicit controlled auth-context validation record found':'No explicit controlled auth-context validation record; request headers alone are insufficient'),
  check('playlist-retrieval',playlistResources.length?'passed':'needs-evidence',playlistResources.reduce(function(a,r){return a.concat([r.id,r.data.requestId]);},[]),playlistResources.length+' captured playlist response(s) parsed'),
  check('media-delivery',!declaredSegments&&!declaredKeys?'not-applicable':declaredSegments&&segmentRequests.length>0&&(!declaredKeys||keyRequests.length>0)?'passed':'needs-evidence',segmentRequests.concat(keyRequests).map(function(r){return r.id;}),segmentRequests.length+' successful segment request(s); '+keyRequests.length+' successful key request(s)'),
  check('subtitle-delivery',!declaredSubs?'not-applicable':subtitleRequests.length?'passed':'needs-evidence',subtitleRequests.map(function(r){return r.id;}),!declaredSubs?'No subtitle pattern was observed in the candidate':subtitleRequests.length+' successful subtitle request(s)'),
  check('playback-resilience',started.length&&sought.length&&recovered.length?'passed':'needs-evidence',started.concat(sought,recovered,quality).map(function(x){return x.session.id;}),started.length+' start, '+sought.length+' seek, '+recovered.length+' recovery, '+quality.length+' quality-switch event(s)')
 ];
 var failed=requests.filter(function(r){return r.data.evidenceType==='provider-regression-check'&&r.data.ok===false;});
 failed.forEach(function(r){var target=checks.filter(function(c){return c.id===r.data.checkId;})[0];if(target){target.status='failed';target.evidenceRefs=unique(target.evidenceRefs.concat([r.id]));target.observed='Explicit failed regression-check evidence';}});
 var passed=checks.filter(function(c){return c.status==='passed';}).length,failedCount=checks.filter(function(c){return c.status==='failed';}).length,na=checks.filter(function(c){return c.status==='not-applicable';}).length,pending=checks.length-passed-failedCount-na;
 return {checks:checks,summary:{total:checks.length,passed:passed,failed:failedCount,pending:pending,notApplicable:na},evidenceRefs:unique(checks.reduce(function(a,c){return a.concat(c.evidenceRefs);},[])),scope:{providerId:providerId,playlistId:playlistId},collectedAt:new Date().toISOString(),rulesVersion:1};
}
function build(repository,workspaceId,providerId){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecord!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),candidate=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-adapter-candidate-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));})[0]||null;
  if(!candidate)return {status:'needs-candidate',message:'Build a provider candidate first.'};
  var plan=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-regression-plan-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt));})[0]||null;
  if(!plan)return {status:'needs-plan',candidate:candidate,message:'Generate a regression plan first.'};
  var blueprint=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-blueprint-v1'&&r.id===candidate.data.blueprintId;})[0]||null;
  if(!blueprint||!blueprint.data||!blueprint.data.playlistId)return {status:'needs-blueprint',candidate:candidate,plan:plan,message:'A provider blueprint with a playlist identity is required to scope evidence safely.'};
  var result=collect(records,plan,candidate,blueprint),data=Object.assign({},plan.data,{checks:plan.data.checks.map(function(old){var fresh=result.checks.filter(function(c){return c.id===old.id;})[0];return Object.assign({},old,fresh||{});}),summary:result.summary,evidenceRefs:unique(arr(plan.data.evidenceRefs).concat(result.evidenceRefs)),collection:{collectedAt:result.collectedAt,rulesVersion:result.rulesVersion,scope:result.scope},status:result.summary.pending===0&&result.summary.failed===0?'evidence-complete':result.summary.failed?'validation-failed':'evidence-incomplete'});
  data.fingerprint=JSON.stringify({candidateId:candidate.id,candidateFingerprint:candidate.data.fingerprint,checks:data.checks.map(function(c){return [c.id,c.status,c.evidenceRefs];}),summary:data.summary});
  var prior=plan;
  if(prior.data.fingerprint===data.fingerprint)return {status:'unchanged',candidate:candidate,plan:prior,data:prior.data};
  var savedRecord=Contracts.createRecord('analysis',data,{id:prior.id,createdAt:prior.createdAt});
  return repository.saveRecord(savedRecord).then(function(saved){
   var event=typeof repository.appendEvent==='function'?repository.appendEvent(Contracts.createEvent('provider.regression-evidence-collected',{planId:saved.id,summary:result.summary,fingerprint:data.fingerprint},{workspaceId:workspaceId,providerId:providerId,producer:{runtime:'lab',module:'stx-provider-evidence-collector',version:'1'}})):Promise.resolve(null);
   return Promise.resolve(event).then(function(){return {status:'updated',candidate:candidate,plan:saved,data:saved.data};});
  });
 });
}
return {collect:collect,build:build};
});
