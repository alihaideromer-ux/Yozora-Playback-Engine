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
function compare(records,options){
 options=options||{};var required=arr(options.requiredCapabilities).length?arr(options.requiredCapabilities):DEFAULT_REQUIRED;
 var providers=arr(records).filter(function(r){return r.kind==='provider'&&r.data&&r.data.identityStatus!=='merged';});
 var rows=providers.map(function(provider){
  var knowledge=latestKnowledge(records,provider.id),data=knowledge&&knowledge.data||{},caps=arr(data.capabilities&&data.capabilities.capabilities),byId={};
  caps.forEach(function(c){byId[c.id]=c;});
  var verified=0,failed=0,untested=0,unknown=0,refs=[],assessed=0;
  caps.forEach(function(c){if(c.status==='verified')verified++;else if(c.status==='failed')failed++;else if(c.status==='untested')untested++;else unknown++;refs=refs.concat(arr(c.evidenceRefs));});
  var requiredRows=required.map(function(id){var c=byId[id]||{id:id,status:'unknown',evidenceRefs:[]};return {id:id,status:c.status||'unknown',evidenceRefs:arr(c.evidenceRefs)};});
  requiredRows.forEach(function(c){if(c.status==='verified'||c.status==='failed')assessed++;});
  var blocked=requiredRows.some(function(c){return c.status==='failed';});
  var ready=requiredRows.every(function(c){return c.status==='verified';});
  var reliability=data.reliability&&data.reliability.score,hasReliability=typeof reliability==='number'&&isFinite(reliability);
  var http=data.behaviour&&data.behaviour.httpOutcomes&&data.behaviour.httpOutcomes.successRate,hasHttp=typeof http==='number'&&isFinite(http);
  var capabilityScore=assessed?Math.round(requiredRows.reduce(function(sum,c){return sum+(c.status==='verified'?1:c.status==='failed'?0:0);},0)/assessed*100):null;
  var weighted=0,weight=0;
  if(capabilityScore!==null){weighted+=capabilityScore*0.6;weight+=0.6;}
  if(hasReliability){weighted+=reliability*0.3;weight+=0.3;}
  if(hasHttp){weighted+=http*0.1;weight+=0.1;}
  var score=weight?Math.round(weighted/weight):null;
  var confidence=assessed>=3&&refs.length>=3?'high':assessed>=2&&refs.length>=1?'medium':'low';
  var eligibility=blocked?'blocked':ready?'core-capabilities-verified':'insufficient-evidence';
  var reasons=[];
  if(blocked)reasons.push('At least one required capability has an explicit failed result.');
  else if(ready)reasons.push('All required core capabilities are verified.');
  else reasons.push('One or more required capabilities remain untested or unknown.');
  if(!hasReliability)reasons.push('No numeric reliability score is available.');
  if(!hasHttp)reasons.push('No captured HTTP response baseline is available.');
  return {providerId:provider.id,name:provider.data.name||provider.data.providerKey||provider.id,providerKey:provider.data.providerKey||null,knowledgeId:knowledge&&knowledge.id||null,score:score,confidence:confidence,eligibility:eligibility,requiredCapabilities:requiredRows,capabilityCounts:{verified:verified,failed:failed,untested:untested,unknown:unknown},capabilityScore:capabilityScore,reliabilityScore:hasReliability?reliability:null,httpResponseRate:hasHttp?http:null,evidenceRefs:Array.from(new Set(refs)),reasons:reasons,updatedAt:stamp(knowledge)||null};
 });
 rows.sort(function(a,b){
  var ae=a.eligibility==='core-capabilities-verified'?0:a.eligibility==='insufficient-evidence'?1:2;
  var be=b.eligibility==='core-capabilities-verified'?0:b.eligibility==='insufficient-evidence'?1:2;
  return ae-be||(a.score===null&&b.score===null?0:b.score===null?-1:a.score===null?1:b.score-a.score)||a.name.localeCompare(b.name);
 });
 rows.forEach(function(row,index){row.position=index+1;});
 return {version:1,requiredCapabilities:required,providers:rows,summary:{providers:rows.length,verifiedCore:rows.filter(function(x){return x.eligibility==='core-capabilities-verified';}).length,blocked:rows.filter(function(x){return x.eligibility==='blocked';}).length,insufficientEvidence:rows.filter(function(x){return x.eligibility==='insufficient-evidence';}).length},method:'Core capability gate first; within each eligibility group, weighted evidence score uses 60% required-capability results, 30% validation reliability, and 10% captured HTTP 2xx rate. Missing inputs are excluded, not scored as zero. HTTP rate is not playback success.'};
}
return {compare:compare,latestKnowledge:latestKnowledge,defaultRequiredCapabilities:DEFAULT_REQUIRED.slice()};
});
