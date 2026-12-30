(function(root,factory){
'use strict';
var Contracts=null,Discovery=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');Discovery=require('./stx-provider-discovery');module.exports=factory(Contracts,Discovery);}
else root.STXProviderDiagnostics=factory(root.STXContracts,root.STXProviderDiscovery);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts,Discovery){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function unique(v){var seen={};return arr(v).filter(function(x){if(!x||seen[x])return false;seen[x]=true;return true;});}
function stamp(r){return String(r&&r.data&&(r.data.startedAt||r.data.updatedAt)||r&&r.createdAt||'');}
function latestByPlaylist(sessions){var map={};arr(sessions).forEach(function(s){var id=s.data&&s.data.playlistId;if(id&&(!map[id]||stamp(s)>stamp(map[id])))map[id]=s;});return Object.keys(map).map(function(k){return map[k];});}
var CHECKS={
 'fresh-resolution':{type:'resolver-failure',stage:'Source resolution',title:'Source resolution did not validate',next:'Capture a fresh source-resolution attempt for this same playlist and compare its result with the previous resolver response.'},
 'auth-context':{type:'request-context-failure',stage:'Authentication and request context',title:'Request context did not validate',next:'Run a controlled context comparison with sensitive values redacted; verify referer, origin, cookies and token refresh independently.'},
 'playlist-retrieval':{type:'playlist-retrieval-failure',stage:'Playlist retrieval',title:'Playlist retrieval or parsing failed',next:'Capture the playlist response body and status, then run the parser against that exact response.'},
 'media-delivery':{type:'media-delivery-failure',stage:'Media and key delivery',title:'Declared media resources did not validate',next:'Compare failed segment/key requests against the exact URIs declared by this playlist; inspect response status and proxy behavior.'},
 'subtitle-delivery':{type:'subtitle-delivery-failure',stage:'Subtitle delivery',title:'Subtitle delivery did not validate',next:'Check the playlist-declared subtitle URI, response status, format and language mapping.'},
 'playback-resilience':{type:'playback-resilience-failure',stage:'Playback resilience',title:'Playback, seek or recovery did not validate',next:'Capture browser playback events around startup, seek and recovery; distinguish source delivery from player-state failure.'}
};
function finding(id,scope,severity,confidence,title,explanation,refs,next,related){
 return {id:id,type:id,severity:severity,confidence:confidence,title:title,explanation:explanation,evidenceRefs:unique(refs),nextTest:next,providerId:scope.providerId,playlistId:scope.playlistId,sessionId:related.sessionId||null,reportId:related.reportId||null};
}
function derive(records,provider){
 records=arr(records);
 if(!provider||provider.kind!=='provider')throw new TypeError('A provider record is required.');
 var providerId=provider.id;
 var sessions=latestByPlaylist(records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-regression-session-v1'&&r.data.providerId===providerId;}));
 var reports=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-regression-report-v1'&&r.data.providerId===providerId;});
 var requests=records.filter(function(r){return r.kind==='request'&&r.data&&r.data.synthetic!==true&&(r.data.providerId===providerId||r.data.providerKey&&r.data.providerKey===provider.data.providerKey);});
 var findings=[];
 sessions.forEach(function(session){
  var playlistId=session.data.playlistId,scope={providerId:providerId,playlistId:playlistId},related={sessionId:session.id,reportId:null};
  arr(session.data.steps).forEach(function(step){
   var def=CHECKS[step.checkId];if(!def||step.status!=='failed'||!arr(step.evidenceRefs).length)return;
   findings.push(finding(def.type,scope,'high','confirmed',def.title,def.stage+' has an explicit failed regression check. The linked evidence confirms this validation stage failed; it does not automatically establish a deeper root cause.',step.evidenceRefs,def.next,related));
  });
  var hasEvidenceBackedFailure=arr(session.data.steps).some(function(step){return step.status==='failed'&&arr(step.evidenceRefs).length>0;});
  if(!hasEvidenceBackedFailure)return;
  requests.filter(function(r){return r.data.playlistId===playlistId;}).forEach(function(r){
   var status=Number(r.data.status),category=Discovery?Discovery.classifyEndpoint(r.data.url||r.data.location||'',{contentType:r.data.contentType||r.data.responseContentType}).category:'unknown';
   if(status===401||status===403){
    findings.push(finding('request-context-suspected',scope,'medium','likely','Authorization or request-context rejection observed','HTTP '+status+' was observed on a provider request. This can indicate missing, expired or mismatched request context; the status alone does not prove which condition caused it.',[r.id],'Compare the same request with controlled, redacted authentication and origin/referer context.',related));
   }else if(status>=500&&status<600){
    findings.push(finding('upstream-instability-suspected',scope,'medium','likely','Upstream server error observed','HTTP '+status+' indicates a server-side response failure on a captured '+category+' request. It does not establish whether the provider, intermediary or upstream dependency caused it.',[r.id],'Repeat the same request in a new capture and compare host, status and response details.',related));
   }
   var explicit=String(r.data.evidenceType||'')+' '+String(r.data.error||r.data.message||'');
   if(/proxy|fragment/i.test(explicit)){
    findings.push(finding('proxy-fragment-compatibility',scope,'medium','likely','Explicit proxy or fragment error recorded','The captured record explicitly references a proxy or fragment error. This is a compatibility lead, not proof that all provider traffic is incompatible.',[r.id],'Compare the original resource URL with the proxied URL and inspect fragment, range and response handling.',related));
   }
  });
 });
 var dedup={},clean=[];
 findings.forEach(function(f){var key=[f.playlistId,f.type,f.evidenceRefs.join(',')].join('|');if(!dedup[key]){dedup[key]=true;clean.push(f);}});
 var insufficient=clean.length===0;
 return {diagnosticsVersion:1,providerId:providerId,status:insufficient?'insufficient-evidence':'diagnoses-available',findings:clean,summary:{confirmed:clean.filter(function(f){return f.confidence==='confirmed';}).length,likely:clean.filter(function(f){return f.confidence==='likely';}).length,playlists:unique(sessions.map(function(s){return s.data.playlistId;})).length},evidenceRefs:unique(clean.reduce(function(a,f){return a.concat(f.evidenceRefs);},[])),scope:'Latest regression session per playlist; request signals restricted to the same playlist when identity is present.',notice:insufficient?'No confirmed or likely diagnosis can be made from the current evidence. Capture a scoped validation session before assigning a cause.':'Diagnoses are scoped to provider and playlist. HTTP status signals are leads, not definitive root-cause claims.',generatedAt:new Date().toISOString()};
}
function build(repository,workspaceId,providerId){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecord!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),provider=records.filter(function(r){return r.kind==='provider'&&r.id===providerId;})[0];
  if(!provider)throw new Error('Provider profile not found.');
  var data=derive(records,provider);data.workspaceId=workspaceId;data.analysisType='stx-provider-diagnostics-v1';
  data.fingerprint=JSON.stringify({status:data.status,findings:data.findings.map(function(f){return [f.id,f.playlistId,f.confidence,f.evidenceRefs,f.nextTest];})});
  var prior=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType===data.analysisType&&r.data.providerId===providerId;})[0]||null;
  if(prior&&prior.data.fingerprint===data.fingerprint)return {status:'unchanged',report:prior,data:prior.data};
  var record=Contracts.createRecord('analysis',data,{id:prior&&prior.id,createdAt:prior&&prior.createdAt});
  return repository.saveRecord(record).then(function(saved){
   if(typeof repository.appendEvent!=='function')return {status:prior?'updated':'built',report:saved,data:saved.data};
   var event=Contracts.createEvent('provider.diagnostics-updated',{diagnosticsId:saved.id,status:data.status,summary:data.summary,fingerprint:data.fingerprint},{workspaceId:workspaceId,providerId:providerId,producer:{runtime:'lab',module:'stx-provider-diagnostics',version:'1'}});
   return repository.appendEvent(event).then(function(){return {status:prior?'updated':'built',report:saved,data:saved.data};});
  });
 });
}
return {derive:derive,build:build,latestByPlaylist:latestByPlaylist};
});
