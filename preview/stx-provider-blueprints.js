(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');module.exports=factory(Contracts);}
else{root.STXProviderBlueprints=factory(root.STXContracts);}
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
var FIELDS=['authMode','validity','authorization','delivery','playlist'];
var LABELS={
 authMode:{public:'Public access',token:'URL token access',cookie:'Cookie-based access',session:'Session-based access',mixed:'Mixed authentication'},
 validity:{persistent:'Persistent access',expirable:'Expiring access',renewable:'Renewable access', 'one-time':'One-time access'},
 authorization:{public:'Public resource authorization',signed:'Signed URL authorization','session-bound':'Session-bound authorization','header-bound':'Header-dependent authorization'},
 delivery:{direct:'Direct media delivery',proxy:'Proxy-mediated delivery','header-dependent':'Header-dependent delivery'},
 playlist:{static:'Static playlist',dynamic:'Dynamic playlist',encrypted:'Encrypted HLS', 'multi-variant':'Multi-variant HLS'}
};
function arr(value){return Array.isArray(value)?value:[];}
function unique(values){var seen={};return values.filter(function(value){if(!value||seen[value])return false;seen[value]=true;return true;});}
function refs(values){return unique(arr(values).map(function(value){return typeof value==='string'?value:value&&value.recordId||value&&value.id||null;}));}
function upsert(kind,data,prior,timestamp){return Contracts.createRecord(kind,data,{id:prior&&prior.id,createdAt:prior&&prior.createdAt||timestamp,updatedAt:timestamp});}
function mechanism(key,category,label,status,confidence,evidenceRefs,observations){
 return {key:key,category:category,label:label,status:status,confidence:confidence,evidenceRefs:unique(evidenceRefs),observations:observations||{}};
}
function derive(provider,records,events,playlist,verified){
 var classification=provider.data.classification||{},observed=provider.data.observed||{},evidence=refs(provider.data.evidenceRefs),mechanisms=[];
 FIELDS.forEach(function(field){
  var value=String(classification[field]||'unknown').toLowerCase();
  if(value!=='unknown'&&LABELS[field]&&LABELS[field][value])mechanisms.push(mechanism(field+':'+value,field,LABELS[field][value],verified?'verified':'classified',verified?'high':provider.data.confidence||'unknown',evidence,{value:value,source:'provider-classification'}));
 });
 var statuses=observed.statuses||{},authSignals=arr(observed.authSignals);
 function observedMechanism(key,category,label,condition,refsList,detail){
  if(condition)mechanisms.push(mechanism(key,category,label,verified?'verified':'observed',verified?'high':'medium',refsList,detail));
 }
 var providerEvents=events.filter(function(event){return ['provider.health-updated','provider.capabilities-observed'].indexOf(event.kind)!==-1&&(event.providerId===provider.id||event.payload&&String(event.payload.providerKey||'').toLowerCase()===String(provider.data.providerKey||'').toLowerCase());});
 var eventRefs=providerEvents.map(function(event){return event.eventId;});
 observedMechanism('http-authentication-rejection','authentication','HTTP authentication rejection observed',!!(Number(statuses[401])||authSignals.some(function(v){return /401/.test(v);})),evidence.concat(eventRefs),{http401:Number(statuses[401])||0,signals:authSignals});
 observedMechanism('http-authorization-denial','authorization','HTTP authorization denial observed',!!(Number(statuses[403])||authSignals.some(function(v){return /403/.test(v);})),evidence.concat(eventRefs),{http403:Number(statuses[403])||0,signals:authSignals});
 observedMechanism('http-rate-limit','rate-limit','HTTP rate limiting observed',!!Number(statuses[429]),evidence.concat(eventRefs),{http429:Number(statuses[429])||0});
 observedMechanism('encrypted-playlist','playlist','Encrypted HLS playlist observed',arr(observed.encryptionMethods).length>0||classification.playlist==='encrypted',evidence,{encryptionMethods:arr(observed.encryptionMethods)});
 observedMechanism('multi-variant-playlist','playlist','Multiple quality variants observed',Number(observed.variantCount)>0||classification.playlist==='multi-variant',evidence,{variantCount:Number(observed.variantCount)||0});
 var capabilityEvents=events.filter(function(event){return event.kind==='provider.capabilities-observed'&&(event.providerId===provider.id||String(event.payload&&event.payload.providerKey||'').toLowerCase()===String(provider.data.providerKey||'').toLowerCase());});
 var latestCapability=capabilityEvents.sort(function(a,b){return String(b.occurredAt||'').localeCompare(String(a.occurredAt||''));})[0]||null;
 var healthEvents=providerEvents.filter(function(event){return event.kind==='provider.health-updated';});
 var sourceEvents=events.filter(function(event){return event.kind==='source.health-updated'&&String(event.payload&&event.payload.providerKey||'').toLowerCase()===String(provider.data.providerKey||'').toLowerCase();});
 return {mechanisms:mechanisms,capabilities:latestCapability&&latestCapability.payload||null,health:healthEvents[0]&&healthEvents[0].payload||null,sourceHealth:sourceEvents[0]&&sourceEvents[0].payload||null,observed:observed,evidenceRefs:evidence.concat(eventRefs,capabilityEvents.map(function(e){return e.eventId;}),healthEvents.map(function(e){return e.eventId;}),sourceEvents.map(function(e){return e.eventId;}))};
}
function build(repository,workspaceId,playlistId){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecords!=='function'||typeof repository.appendEvent!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 if(!workspaceId||!playlistId)return Promise.reject(new TypeError('Workspace and playlist are required.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var playlist=(opened.playlists||[]).filter(function(item){return item.id===playlistId;})[0];
  if(!playlist||playlist.data.workspaceId!==workspaceId)throw new Error('Playlist does not belong to the selected workspace.');
  var records=opened.records||[],events=typeof repository.listEvents==='function'?null:[];
  var provider=records.filter(function(item){return item.kind==='provider'&&item.id===playlist.data.providerId;})[0]||null;
  if(!provider&&playlist.data.sourceId){var source=records.filter(function(item){return item.kind==='source'&&item.id===playlist.data.sourceId;})[0];if(source&&source.data.providerId)provider=records.filter(function(item){return item.kind==='provider'&&item.id===source.data.providerId;})[0]||null;}
  if(!provider){var candidates=records.filter(function(item){return item.kind==='provider'&&item.data&&item.data.workspaceId===workspaceId;});if(candidates.length===1)provider=candidates[0];}
  if(!provider)return {status:'needs-provider',workspace:opened.workspace,playlist:playlist,mechanisms:[],strategy:null,blueprint:null,message:'Register or link a provider before building its blueprint.'};
  var allEvents=typeof repository.listEvents==='function'?repository.listEvents():Promise.resolve([]);
  return Promise.resolve(allEvents).then(function(eventRows){
   var latestRun=records.filter(function(item){return item.kind==='analysis'&&item.data&&item.data.analysisType==='stx-regression-run'&&item.data.playlistId===playlistId;}).sort(function(a,b){return String(b.createdAt).localeCompare(String(a.createdAt));})[0]||null;
   var summary=latestRun&&latestRun.data.result&&latestRun.data.result.summary;
   var verified=!!(latestRun&&latestRun.data.status==='complete'&&summary&&summary.failed===0&&summary.pending===0&&!latestRun.data.synthetic&&!playlist.data.synthetic);
   var derived=derive(provider,records,eventRows||[],playlist,verified),timestamp=new Date().toISOString();
   var priorBlueprint=records.filter(function(item){return item.kind==='analysis'&&item.data&&item.data.analysisType==='stx-provider-blueprint-v1'&&item.data.playlistId===playlistId&&item.data.providerId===provider.id;})[0]||null;
   var blueprintData={workspaceId:workspaceId,playlistId:playlistId,providerId:provider.id,providerKey:provider.data.providerKey,analysisType:'stx-provider-blueprint-v1',blueprintVersion:1,status:verified?'verified':'draft',confidence:verified?'high':provider.data.confidence||'unknown',synthetic:!!(playlist.data.synthetic||opened.workspace.data.title&&/^\[TEST\]/i.test(opened.workspace.data.title)),classification:provider.data.classification||{},observations:{providerObserved:provider.data.observed||{},runtimeCapabilities:derived.capabilities,runtimeHealth:derived.health,sourceHealth:derived.sourceHealth},mechanismKeys:derived.mechanisms.map(function(item){return item.key;}),mechanismRefs:[],strategyId:null,regressionRunId:latestRun&&latestRun.id||null,evidenceRefs:unique(derived.evidenceRefs.concat(refs(provider.data.evidenceRefs))),updatedAt:timestamp};
   blueprintData.fingerprint=JSON.stringify({status:blueprintData.status,classification:blueprintData.classification,observations:blueprintData.observations,mechanismKeys:blueprintData.mechanismKeys,evidenceRefs:blueprintData.evidenceRefs,regressionRunId:blueprintData.regressionRunId});
   if(priorBlueprint&&priorBlueprint.data.fingerprint===blueprintData.fingerprint&&provider.data.blueprintId===priorBlueprint.id){
    var unchangedMechanisms=records.filter(function(item){return item.kind==='mechanism'&&item.data&&item.data.blueprintId===priorBlueprint.id;});
    var unchangedStrategy=records.filter(function(item){return item.kind==='strategy'&&item.data&&item.data.blueprintId===priorBlueprint.id;})[0]||null;
    var unchangedTest=records.filter(function(item){return item.kind==='regression-test'&&item.data&&item.data.blueprintId===priorBlueprint.id;})[0]||null;
    return {status:'unchanged',workspace:opened.workspace,playlist:playlist,provider:provider,blueprint:priorBlueprint,mechanisms:unchangedMechanisms,strategy:unchangedStrategy,regressionTest:unchangedTest,verified:verified};
   }
   var blueprint=upsert('analysis',blueprintData,priorBlueprint,timestamp);
   var priorMechanisms=records.filter(function(item){return item.kind==='mechanism'&&item.data&&item.data.autoGeneratedBy==='stx-provider-blueprints-v1'&&item.data.playlistId===playlistId&&item.data.providerId===provider.id;});
   var savedMechanisms=derived.mechanisms.map(function(item){
    var prior=priorMechanisms.filter(function(row){return row.data.mechanismKey===item.key;})[0]||null;
    return upsert('mechanism',{workspaceId:workspaceId,playlistId:playlistId,providerId:provider.id,blueprintId:blueprint.id,autoGeneratedBy:'stx-provider-blueprints-v1',mechanismKey:item.key,category:item.category,title:item.label,status:item.status,confidence:item.confidence,summary:item.status==='verified'?'Validated by a complete real-provider regression run.':'Derived from saved provider classification or observed runtime evidence; verification is still required.',observations:item.observations,evidenceRefs:item.evidenceRefs,synthetic:blueprintData.synthetic},prior,timestamp);
   });
   var priorStrategy=records.filter(function(item){return item.kind==='strategy'&&item.data&&item.data.autoGeneratedBy==='stx-provider-blueprints-v1'&&item.data.playlistId===playlistId&&item.data.providerId===provider.id;})[0]||null;
   var steps=[{id:'review-evidence',label:'Review provider evidence and provenance',status:blueprintData.evidenceRefs.length?'complete':'needs-evidence'},{id:'reproduce-mechanisms',label:'Reproduce each observed mechanism',status:savedMechanisms.length?'next':'needs-evidence'},{id:'verify-auth-delivery',label:'Verify authentication and delivery dependencies',status:verified?'complete':'needs-live-test'},{id:'run-regression',label:'Run real-provider regression checks',status:verified?'complete':'needs-validation'},{id:'promote-blueprint',label:'Promote verified provider knowledge for reuse',status:verified?'complete':'blocked-unverified'}];
   var actions=savedMechanisms.filter(function(item){return item.data.status!=='verified';}).map(function(item){
    var category=item.data.category,action=category==='authentication'?'Capture a fresh session and compare the required authentication context across resolver, manifest and segment requests.':category==='authorization'?'Repeat the same resource request with the observed session and record which authorization boundary returns access denial.':category==='rate-limit'?'Record request frequency, retry timing and any provider cooldown response before selecting a retry policy.':category==='playlist'?'Capture and parse the playlist again, then compare variants, renditions, encryption and segment references.':category==='validity'?'Re-resolve after a controlled delay and compare whether the source remains valid or needs renewal.':category==='delivery'?'Compare direct and proxy delivery while preserving the same source identity and safe request metadata.':'Repeat the observed behavior with a fresh capture and attach the result.';
    return {mechanismId:item.id,mechanismKey:item.data.mechanismKey,title:item.data.title,action:action,expectedEvidence:'A repeatable capture or playback observation linked to this mechanism.'};
   });
   var strategy=upsert('strategy',{workspaceId:workspaceId,playlistId:playlistId,providerId:provider.id,blueprintId:blueprint.id,autoGeneratedBy:'stx-provider-blueprints-v1',title:'Provider blueprint strategy · '+provider.data.providerKey,status:verified?'validated':'active',synthetic:blueprintData.synthetic,steps:steps,actions:actions,mechanismIds:savedMechanisms.map(function(item){return item.id;}),recommendations:actions.map(function(item){return item.action;}),evidenceRefs:blueprintData.evidenceRefs},priorStrategy,timestamp);
   blueprintData.mechanismRefs=savedMechanisms.map(function(item){return item.id;});blueprintData.strategyId=strategy.id;blueprint.data=blueprintData;
   var nextProvider=Object.assign({},provider,{revision:provider.revision+1,updatedAt:timestamp,data:Object.assign({},provider.data,{blueprintId:blueprint.id,blueprintStatus:blueprintData.status,blueprintConfidence:blueprintData.confidence,mechanismIds:blueprintData.mechanismRefs,strategyId:strategy.id})});
   var priorTest=records.filter(function(item){return item.kind==='regression-test'&&item.data&&item.data.playlistId===playlistId&&item.data.providerId===provider.id;})[0]||null;
   var checks=(priorTest&&arr(priorTest.data.checks)||[]).slice();
   savedMechanisms.forEach(function(item){var id='mechanism-'+item.data.mechanismKey;if(!checks.some(function(check){return check.id===id;}))checks.push({id:id,label:'Verify '+item.data.title,status:item.data.status==='verified'?'pass':'pending',evidenceRefs:item.data.evidenceRefs});});
   var regression=upsert('regression-test',{workspaceId:workspaceId,playlistId:playlistId,providerId:provider.id,blueprintId:blueprint.id,title:'Provider blueprint regression · '+provider.data.providerKey,status:verified?'validated':'draft',synthetic:blueprintData.synthetic,checks:checks,mechanismIds:blueprintData.mechanismRefs,evidenceRefs:blueprintData.evidenceRefs,lastRunId:latestRun&&latestRun.id||null},priorTest,timestamp);
   return repository.saveRecords([blueprint].concat(savedMechanisms,[strategy,nextProvider,regression])).then(function(saved){
    var persistedBlueprint=saved[0],persistedMechanisms=saved.slice(1,1+savedMechanisms.length),persistedStrategy=saved[1+savedMechanisms.length],persistedProvider=saved[2+savedMechanisms.length],persistedTest=saved[3+savedMechanisms.length];
    var event=Contracts.createEvent('provider.blueprint-built',{blueprintId:persistedBlueprint.id,strategyId:persistedStrategy.id,mechanismIds:persistedMechanisms.map(function(item){return item.id;}),status:blueprintData.status,confidence:blueprintData.confidence,mechanismCount:persistedMechanisms.length,synthetic:blueprintData.synthetic},{workspaceId:workspaceId,playlistId:playlistId,providerId:provider.id,correlationId:Contracts.createId('cor'),producer:{runtime:'lab',module:'stx-provider-blueprints',version:'1'}});
    return repository.appendEvent(event).then(function(){return {status:'built',workspace:opened.workspace,playlist:playlist,provider:persistedProvider,blueprint:persistedBlueprint,mechanisms:persistedMechanisms,strategy:persistedStrategy,regressionTest:persistedTest,verified:verified};});
   });
  });
 });
}
return {build:build,derive:derive};
});
