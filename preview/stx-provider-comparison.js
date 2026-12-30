(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.STXProviderComparison=factory();
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function stamp(r){return String(r&&r.data&&(r.data.generatedAt||r.data.updatedAt)||r&&r.updatedAt||r&&r.createdAt||'');}
function latestKnowledge(records,providerId){
 return arr(records).filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-knowledge-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return stamp(b).localeCompare(stamp(a));})[0]||null;
}
var DEFAULT_REQUIRED=['source-resolution','hls','media-delivery'];
var PROFILES={
 any:{label:'Any stream',requiredCapabilities:['source-resolution','media-delivery']},
 hls:{label:'HLS',requiredCapabilities:['source-resolution','hls','media-delivery']},
 'hls-subtitles':{label:'HLS + subtitles',requiredCapabilities:['source-resolution','hls','media-delivery','subtitles']},
 'hls-adaptive':{label:'HLS + quality switching and seeking',requiredCapabilities:['source-resolution','hls','media-delivery','quality-switching','seeking']},
 'hls-authenticated':{label:'HLS + authentication context',requiredCapabilities:['source-resolution','authentication-context','hls','media-delivery']},
 'hls-encrypted':{label:'HLS + encryption',requiredCapabilities:['source-resolution','hls','media-delivery','encryption']},
 'hls-complete':{label:'HLS + full playback checks',requiredCapabilities:['source-resolution','authentication-context','hls','media-delivery','subtitles','encryption','quality-switching','seeking','recovery']},
 dash:{label:'DASH',requiredCapabilities:['source-resolution','dash','media-delivery']},
 'dash-subtitles':{label:'DASH + subtitles',requiredCapabilities:['source-resolution','dash','media-delivery','subtitles']}
};
function scoreRows(requiredRows){
 var assessed=requiredRows.filter(function(c){return c.status==='verified'||c.status==='failed';}).length;
 var verified=requiredRows.filter(function(c){return c.status==='verified';}).length;
 var blocked=requiredRows.some(function(c){return c.status==='failed';});
 var ready=requiredRows.length>0&&requiredRows.every(function(c){return c.status==='verified';});
 return {assessed:assessed,capabilityScore:assessed?Math.round(verified/assessed*100):null,blocked:blocked,ready:ready,eligibility:blocked?'blocked':ready?'requirements-verified':'insufficient-evidence'};
}
function compare(records,options){
 options=options||{};var required=arr(options.requiredCapabilities).length?arr(options.requiredCapabilities):DEFAULT_REQUIRED;
 var providers=arr(records).filter(function(r){return r.kind==='provider'&&r.data&&r.data.identityStatus!=='merged';});
 var rows=providers.map(function(provider){
  var knowledge=latestKnowledge(records,provider.id),data=knowledge&&knowledge.data||{},caps=arr(data.capabilities&&data.capabilities.capabilities),byId={};
  caps.forEach(function(c){byId[c.id]=c;});
  var verified=0,failed=0,untested=0,unknown=0,refs=[];
  caps.forEach(function(c){if(c.status==='verified')verified++;else if(c.status==='failed')failed++;else if(c.status==='untested')untested++;else unknown++;refs=refs.concat(arr(c.evidenceRefs));});
  var requiredRows=required.map(function(id){var c=byId[id]||{id:id,status:'unknown',evidenceRefs:[]};return {id:id,status:c.status||'unknown',evidenceRefs:arr(c.evidenceRefs)};});
  var state=scoreRows(requiredRows),reliability=data.reliability&&data.reliability.score,hasReliability=typeof reliability==='number'&&isFinite(reliability);
  var http=data.behaviour&&data.behaviour.httpOutcomes&&data.behaviour.httpOutcomes.successRate,hasHttp=typeof http==='number'&&isFinite(http);
  var weighted=0,weight=0;if(state.capabilityScore!==null){weighted+=state.capabilityScore*.6;weight+=.6;}if(hasReliability){weighted+=reliability*.3;weight+=.3;}if(hasHttp){weighted+=http*.1;weight+=.1;}
  var score=weight?Math.round(weighted/weight):null,confidence=state.assessed>=3&&refs.length>=3?'high':state.assessed>=2&&refs.length?'medium':'low';
  var reasons=[];if(state.blocked)reasons.push('At least one required capability has an explicit failed result.');else if(state.ready)reasons.push('All required core capabilities are verified.');else reasons.push('One or more required capabilities remain untested or unknown.');if(!hasReliability)reasons.push('No numeric reliability score is available.');if(!hasHttp)reasons.push('No captured HTTP response baseline is available.');
  return {providerId:provider.id,name:provider.data.name||provider.data.providerKey||provider.id,providerKey:provider.data.providerKey||null,knowledgeId:knowledge&&knowledge.id||null,score:score,confidence:confidence,eligibility:state.blocked?'blocked':state.ready?'core-capabilities-verified':'insufficient-evidence',requiredCapabilities:requiredRows,capabilityCounts:{verified:verified,failed:failed,untested:untested,unknown:unknown},capabilityScore:state.capabilityScore,reliabilityScore:hasReliability?reliability:null,httpResponseRate:hasHttp?http:null,evidenceRefs:Array.from(new Set(refs)),reasons:reasons,updatedAt:stamp(knowledge)||null};
 });
 rows.sort(function(a,b){var ae=a.eligibility==='core-capabilities-verified'?0:a.eligibility==='insufficient-evidence'?1:2,be=b.eligibility==='core-capabilities-verified'?0:b.eligibility==='insufficient-evidence'?1:2;return ae-be||(a.score===null&&b.score===null?0:b.score===null?-1:a.score===null?1:b.score-a.score)||a.name.localeCompare(b.name);});
 rows.forEach(function(row,index){row.position=index+1;});
 return {version:1,requiredCapabilities:required,providers:rows,summary:{providers:rows.length,verifiedCore:rows.filter(function(x){return x.eligibility==='core-capabilities-verified';}).length,blocked:rows.filter(function(x){return x.eligibility==='blocked';}).length,insufficientEvidence:rows.filter(function(x){return x.eligibility==='insufficient-evidence';}).length},method:'Core capability gate first; within each eligibility group, weighted evidence score uses 60% required-capability results, 30% validation reliability, and 10% captured HTTP 2xx rate. Missing inputs are excluded, not scored as zero. HTTP rate is not playback success.'};
}
function compareForRequirement(records,profileId){
 var profile=profileId&&typeof profileId==='object'?profileId:(PROFILES[profileId]||PROFILES.any),required=profile.requiredCapabilities,providers=arr(records).filter(function(r){return r.kind==='provider'&&r.data&&r.data.identityStatus!=='merged';});
 var rows=providers.map(function(provider){
  var knowledge=latestKnowledge(records,provider.id),data=knowledge&&knowledge.data||{},caps=arr(data.capabilities&&data.capabilities.capabilities);
  var playlistIds=[];caps.forEach(function(cap){arr(cap.playlistScopes).forEach(function(scope){if(scope.playlistId&&playlistIds.indexOf(scope.playlistId)===-1)playlistIds.push(scope.playlistId);});});
  var scopes=playlistIds.map(function(playlistId){
   var requiredRows=required.map(function(id){var cap=caps.filter(function(c){return c.id===id;})[0],scope=cap&&arr(cap.playlistScopes).filter(function(s){return s.playlistId===playlistId;})[0];return {id:id,status:scope&&scope.status||'unknown',evidenceRefs:arr(scope&&scope.evidenceRefs),sessionId:scope&&scope.sessionId||null};});
   var state=scoreRows(requiredRows),refs=[];requiredRows.forEach(function(c){refs=refs.concat(c.evidenceRefs);});
   return {playlistId:playlistId,requiredCapabilities:requiredRows,eligibility:state.eligibility,capabilityScore:state.capabilityScore,assessed:state.assessed,evidenceRefs:Array.from(new Set(refs)),updatedAt:arr(caps.reduce(function(all,c){return all.concat(arr(c.playlistScopes).filter(function(s){return s.playlistId===playlistId;}).map(function(s){return s.lastObservedAt;}));},[])).filter(Boolean).sort().slice(-1)[0]||null};
  });
  scopes.sort(function(a,b){var rank={ 'requirements-verified':0,'insufficient-evidence':1,'blocked':2};return rank[a.eligibility]-rank[b.eligibility]||(b.capabilityScore===null?-1:a.capabilityScore===null?1:b.capabilityScore-a.capabilityScore)||String(b.updatedAt||'').localeCompare(String(a.updatedAt||''));});
  var best=scopes[0]||{playlistId:null,requiredCapabilities:required.map(function(id){return {id:id,status:'unknown',evidenceRefs:[],sessionId:null};}),eligibility:'insufficient-evidence',capabilityScore:null,assessed:0,evidenceRefs:[],updatedAt:null};
  var reasons=best.eligibility==='requirements-verified'?['Every requested capability is verified for this exact playlist scope.']:best.eligibility==='blocked'?['At least one requested capability explicitly failed for this exact playlist scope.']:['This playlist does not yet have complete evidence for the requested capabilities.'];
  if(!best.playlistId)reasons.push('No playlist-scoped validation evidence exists for this provider.');
  return {providerId:provider.id,name:provider.data.name||provider.data.providerKey||provider.id,providerKey:provider.data.providerKey||null,knowledgeId:knowledge&&knowledge.id||null,playlistId:best.playlistId,eligibility:best.eligibility,capabilityScore:best.capabilityScore,requiredCapabilities:best.requiredCapabilities,confidence:best.assessed>=required.length&&best.evidenceRefs.length?'high':best.assessed?'medium':'low',evidenceRefs:best.evidenceRefs,reasons:reasons,availablePlaylistScopes:scopes.length,otherScopes:scopes.slice(1)};
 });
 rows.sort(function(a,b){var rank={'requirements-verified':0,'insufficient-evidence':1,'blocked':2};return rank[a.eligibility]-rank[b.eligibility]||(b.capabilityScore===null?-1:a.capabilityScore===null?1:b.capabilityScore-a.capabilityScore)||a.name.localeCompare(b.name);});
 rows.forEach(function(row,index){row.position=index+1;});
 return {version:1,profileId:typeof profileId==='string'&&profileId in PROFILES?profileId:'request',profileLabel:profile.label,requiredCapabilities:required,providers:rows,summary:{providers:rows.length,verified:rows.filter(function(r){return r.eligibility==='requirements-verified';}).length,blocked:rows.filter(function(r){return r.eligibility==='blocked';}).length,insufficientEvidence:rows.filter(function(r){return r.eligibility==='insufficient-evidence';}).length},method:'Each provider is evaluated against its own exact playlist IDs. Capability evidence from different playlists is never combined. A provider-wide pass cannot substitute for playlist-scoped proof.'};
}
function observedOutcomes(records,providerId,playlistId){
 var scoped=arr(records).filter(function(r){var d=r&&r.data||{};return r&&r.kind==='request'&&d.synthetic!==true&&d.providerId===providerId&&d.playlistId===playlistId;});
 var resolutions=scoped.filter(function(r){return r.data.evidenceType==='provider-source-resolution';});
 var sessions=arr(records).filter(function(r){var d=r&&r.data||{};return r&&r.kind==='playback-session'&&d.synthetic!==true&&d.providerId===providerId&&d.playlistId===playlistId;});
 var events=sessions.reduce(function(all,s){return all.concat(arr(s.data.events).map(function(e){return {event:e,sessionId:s.id};}));},[]);
 function count(names){return events.filter(function(x){return names.indexOf(String(x.event.name||''))!==-1;}).length;}
 return {resolution:{attempts:resolutions.length,resolved:resolutions.filter(function(r){return r.data.ok===true;}).length,failed:resolutions.filter(function(r){return r.data.ok===false;}).length,unknown:resolutions.filter(function(r){return r.data.ok!==true&&r.data.ok!==false;}).length,evidenceRefs:resolutions.map(function(r){return r.id;})},playback:{sessions:sessions.length,started:count(['playback-started']),mediaReady:count(['canplay']),recovered:count(['playback-recovered']),seeked:count(['seeked']),qualitySwitched:count(['quality-switched']),errors:count(['playback-error','error']),sessionRefs:sessions.map(function(s){return s.id;})},scope:{providerId:providerId,playlistId:playlistId},interpretation:'Observed records only. Resolution success is not playback success; playback events are counted independently. Missing events are not treated as failures.'};
}
function recommendForRequest(records,request){
 request=request||{};
 var format=['hls','dash','any'].indexOf(String(request.format||'hls').toLowerCase())!==-1?String(request.format||'hls').toLowerCase():'hls';
 var required=['source-resolution','media-delivery'];
 if(format==='hls')required.splice(1,0,'hls');
 if(format==='dash')required.splice(1,0,'dash');
 if(request.subtitles===true)required.push('subtitles');
 if(request.adaptive===true){required.push('quality-switching');required.push('seeking');}
 if(request.authentication===true)required.push('authentication-context');
 if(request.encryption===true)required.push('encryption');
 if(request.recovery===true)required.push('recovery');
 var labels={hls:'HLS',dash:'DASH',any:'Any stream'};
 var result=compareForRequirement(records,{label:labels[format]+' playback request',requiredCapabilities:required});
 result.request={format:format,subtitles:request.subtitles===true,adaptive:request.adaptive===true,authentication:request.authentication===true,encryption:request.encryption===true,recovery:request.recovery===true};
 result.providers.forEach(function(row){
  row.recommendation=row.eligibility==='requirements-verified'?'recommended':row.eligibility==='blocked'?'exclude-for-this-request':'needs-validation';
  row.observedOutcomes=observedOutcomes(records,row.providerId,row.playlistId);\n  row.matchReasons=row.requiredCapabilities.map(function(cap){return {capability:cap.id,status:cap.status,reason:cap.status==='verified'?'Verified for this playlist':cap.status==='failed'?'Explicit failure for this playlist':'Evidence is missing or incomplete'};});
 });
 result.method='A provider is recommended only when every requested capability is verified on the same exact playlist. Explicit failures are excluded; unknown or untested requirements need validation. This is evidence-based suitability, not a live availability check.';
 return result;
}
return {compare:compare,observedOutcomes:observedOutcomes,recommendForRequest:recommendForRequest,compareForRequirement:compareForRequirement,latestKnowledge:latestKnowledge,defaultRequiredCapabilities:DEFAULT_REQUIRED.slice(),requirementProfiles:PROFILES};
});
