(function(root,factory){
'use strict';
var Contracts=null,Recovery=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');Recovery=require('./stx-provider-recovery');module.exports=factory(Contracts,Recovery);}
else root.STXProviderKnowledge=factory(root.STXContracts,root.STXProviderRecovery);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts,Recovery){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function unique(v){var seen={};return arr(v).filter(function(x){if(x===null||x===undefined||x===''||seen[String(x)])return false;seen[String(x)]=true;return true;});}
function stamp(r){return String(r&&r.data&&(r.data.startedAt||r.data.updatedAt||r.data.generatedAt)||r&&r.updatedAt||r&&r.createdAt||'');}
function latest(records,type,providerId){return arr(records).filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType===type&&r.data.providerId===providerId;}).sort(function(a,b){return stamp(b).localeCompare(stamp(a));})[0]||null;}
function latestSessions(records,providerId){var map={};arr(records).forEach(function(r){if(r.kind!=='analysis'||!r.data||r.data.analysisType!=='stx-provider-regression-session-v1'||r.data.providerId!==providerId||!r.data.playlistId)return;var id=r.data.playlistId;if(!map[id]||stamp(r)>stamp(map[id]))map[id]=r;});return Object.keys(map).map(function(id){return map[id];});}
function addRecommendation(list,item){var key=[item.playlistId||'',item.checkId||'',item.type||''].join('|');if(!list.some(function(x){return x.key===key;})){item.key=key;list.push(item);}}
function deriveBehaviour(learning){
 learning=learning||{};
 var patterns=arr(learning.patterns),changes=learning.changeSummary||{},statusTotals={},endpointRows=[],refs=[];
 patterns.forEach(function(pattern){
  var statuses=pattern.statuses||{},total=0,success=0,client=0,server=0,redirect=0;
  Object.keys(statuses).forEach(function(code){var n=Number(statuses[code])||0,s=Number(code);total+=n;statusTotals[code]=(statusTotals[code]||0)+n;if(s>=200&&s<300)success+=n;else if(s>=300&&s<400)redirect+=n;else if(s>=400&&s<500)client+=n;else if(s>=500&&s<600)server+=n;});
  refs=refs.concat(arr(pattern.evidenceRefs));
  endpointRows.push({key:pattern.key,host:pattern.host,category:pattern.category,pathPattern:pattern.pathPattern,observations:Number(pattern.occurrences)||total,captures:Number(pattern.captureCount)||0,episodeCount:Number(pattern.episodeCount)||0,statusCounts:statuses,httpSuccessRate:total?Math.round(success/total*100):null,clientErrors:client,serverErrors:server,redirects:redirect,observation:'captured HTTP outcomes; not a playback-success measurement',evidenceRefs:unique(pattern.evidenceRefs)});
 });
 endpointRows.sort(function(a,b){return (b.serverErrors+b.clientErrors)-(a.serverErrors+a.clientErrors)||b.observations-a.observations;});
 var newPatterns=arr(changes.newPatterns),notObserved=arr(changes.removedPatterns),statusChanges=arr(changes.statusChanges),newPlaylist=arr(changes.newPlaylistPatterns);
 var riskyStatusChanges=statusChanges.filter(function(change){return arr(change.statuses).some(function(code){return Number(code)>=400;});});
 var total=Object.keys(statusTotals).reduce(function(sum,code){return sum+(Number(statusTotals[code])||0);},0);
 var successful=Object.keys(statusTotals).reduce(function(sum,code){var n=Number(statusTotals[code])||0;return sum+(Number(code)>=200&&Number(code)<300?n:0);},0);
 return {status:changes.changed?'changed':'no-detected-change',changeSummary:{newPatterns:newPatterns.length,notObservedPatterns:notObserved.length,statusChanges:statusChanges.length,riskyStatusChanges:riskyStatusChanges.length,newPlaylistPatterns:newPlaylist.length},httpOutcomes:{observedRequests:total,successful2xx:successful,successRate:total?Math.round(successful/total*100):null,statusCounts:statusTotals,interpretation:'HTTP response outcomes only. They do not establish that media decoded or playback succeeded.'},signals:{
  elevatedHttpErrors:endpointRows.filter(function(row){return row.clientErrors+row.serverErrors>0;}).length,
  newErrorStatusPatterns:riskyStatusChanges.map(function(change){var pattern=patterns.filter(function(item){return item.key===change.key;})[0]||{};return {key:change.key,statuses:arr(change.statuses).filter(function(code){return Number(code)>=400;}),evidenceRefs:unique(pattern.evidenceRefs)};}),
  newlyObservedEndpoints:newPatterns,notObservedInCurrentEvidence:notObserved,
  playlistShapeChanges:newPlaylist
 },topEndpoints:endpointRows.slice(0,20),endpointPatternCount:endpointRows.length,evidenceRefs:unique(refs)};
}
function deriveCapabilities(records,providerId,sessions){
 var defs=[
  {id:'source-resolution',label:'Source resolution',checkId:'fresh-resolution'},
  {id:'authentication-context',label:'Authentication context',checkId:'auth-context'},
  {id:'hls',label:'HLS playlist parsing',checkId:'playlist-retrieval'},
  {id:'dash',label:'DASH manifest support',checkId:null},
  {id:'media-delivery',label:'Media segment delivery',checkId:'media-delivery'},
  {id:'encryption',label:'Encryption and key delivery',checkId:null},
  {id:'subtitles',label:'Subtitle discovery and delivery',checkId:'subtitle-delivery'},
  {id:'quality-switching',label:'Quality switching',checkId:null},
  {id:'seeking',label:'Seeking',checkId:null},
  {id:'recovery',label:'Playback recovery',checkId:null}
 ];
 var scoped=arr(sessions).map(function(session){
  var d=session.data||{},steps=arr(d.steps),events=[];
  arr(records).forEach(function(record){
   if(record.kind!=='playback-session'||!record.data||record.data.providerId!==providerId||record.data.playlistId!==d.playlistId||record.data.synthetic===true)return;
   events=events.concat(arr(record.data.events).map(function(event){return {event:event,record:record};}));
  });
  function eventEvidence(name){return events.filter(function(x){return x.event.name===name;});}
  return {playlistId:d.playlistId,sessionId:session.id,updatedAt:d.updatedAt||d.startedAt||session.updatedAt||session.createdAt,steps:steps,events:events,eventEvidence:eventEvidence};
 });
 var capabilities=defs.map(function(def){
  var scopes=scoped.map(function(scope){
   var step=def.checkId&&scope.steps.filter(function(x){return x.checkId===def.checkId;})[0],ev=[],state='unknown',refs=[];
   if(def.checkId){
    if(!step){state='untested';}
    else {state=step.status==='passed'?'verified':step.status==='failed'?'failed':step.status==='not-applicable'?'unknown':'untested';refs=arr(step.evidenceRefs);}
   } else if(def.id==='quality-switching'||def.id==='seeking'||def.id==='recovery'){
    var name=def.id==='quality-switching'?'quality-switched':def.id==='seeking'?'seeked':'playback-recovered';
    ev=scope.eventEvidence(name);
    if(ev.length){state='verified';refs=ev.map(function(x){return x.record.id;});}
    else if(scope.steps.some(function(x){return x.checkId==='playback-resilience';})){state='untested';}
   }
   return {playlistId:scope.playlistId,sessionId:scope.sessionId,status:state,lastObservedAt:scope.updatedAt||null,evidenceRefs:unique(refs)};
  });
  var states=scopes.map(function(x){return x.status;}),status='unknown';
  if(states.indexOf('failed')!==-1&&states.indexOf('verified')===-1)status='failed';
  else if(states.length&&states.every(function(x){return x==='verified';}))status='verified';
  else if(states.length&&(states.indexOf('verified')!==-1||states.indexOf('failed')!==-1))status='untested';
  else if(states.length&&states.indexOf('untested')!==-1)status='untested';
  return {id:def.id,label:def.label,status:status,confidence:status==='verified'||status==='failed'?'evidence-backed':status==='untested'?'limited':'none',evidenceRefs:unique(scopes.reduce(function(a,x){return a.concat(x.evidenceRefs);},[])),lastObservedAt:scopes.map(function(x){return x.lastObservedAt;}).filter(Boolean).sort().slice(-1)[0]||null,playlistScopes:scopes};
 });
 var counts={verified:0,failed:0,untested:0,unknown:0};
 capabilities.forEach(function(c){counts[c.status]=(counts[c.status]||0)+1;});
 return {version:1,capabilities:capabilities,summary:counts,scope:'Provider summary is derived from the latest validation session for each playlist. Playlist-level results remain visible; absent evidence is never treated as failure.',evidenceRefs:unique(capabilities.reduce(function(a,c){return a.concat(c.evidenceRefs);},[]))};
}
function derive(records,provider,inputs){
 records=arr(records);inputs=inputs||{};
 if(!provider||provider.kind!=='provider')throw new TypeError('A provider record is required.');
 var learning=inputs.learning||{},reliability=inputs.reliability||{},diagnostics=inputs.diagnostics||{},recovery=inputs.recovery||{},candidate=inputs.candidate||{};
 var patterns=arr(learning.patterns),playlistPatterns=arr(learning.playlistPatterns),findings=arr(diagnostics.findings),attempts=arr(recovery.attempts),playbook=arr(recovery.playbook),sessions=latestSessions(records,provider.id);
 var behaviour=deriveBehaviour(learning);\n var capabilities=deriveCapabilities(records,provider.id,sessions);
 var recommendations=[],unresolved=[],confirmed=findings.filter(function(f){return f.confidence==='confirmed';}),likely=findings.filter(function(f){return f.confidence!=='confirmed';});
 confirmed.forEach(function(f){var checkId=Recovery&&Recovery.checkByDiagnosis[f.type];if(!checkId)return;addRecommendation(recommendations,{type:'confirmed-failure-retest',priority:'critical',score:100,playlistId:f.playlistId,sessionId:f.sessionId,checkId:checkId,title:'Retest: '+f.title,reason:'A confirmed, evidence-linked regression failure remains the strongest actionable signal.',nextTest:f.nextTest,evidenceRefs:unique(f.evidenceRefs)});unresolved.push({type:f.type,severity:f.severity,confidence:f.confidence,playlistId:f.playlistId,title:f.title,evidenceRefs:unique(f.evidenceRefs),nextTest:f.nextTest});});
 likely.forEach(function(f){var checkId=Recovery&&Recovery.checkByDiagnosis[f.type];if(!checkId)return;addRecommendation(recommendations,{type:'likely-signal-validation',priority:'high',score:75,playlistId:f.playlistId,sessionId:f.sessionId,checkId:checkId,title:'Validate signal: '+f.title,reason:'This is a likely signal, not a confirmed root cause. Run a scoped check before changing provider knowledge.',nextTest:f.nextTest,evidenceRefs:unique(f.evidenceRefs)});unresolved.push({type:f.type,severity:f.severity,confidence:f.confidence,playlistId:f.playlistId,title:f.title,evidenceRefs:unique(f.evidenceRefs),nextTest:f.nextTest});});
 var applicable=['fresh-resolution','auth-context','playlist-retrieval','media-delivery','subtitle-delivery','playback-resilience'];
 sessions.forEach(function(session){var steps=arr(session.data.steps);applicable.forEach(function(checkId){var step=steps.filter(function(x){return x.checkId===checkId;})[0];if(!step||['passed','failed','not-applicable'].indexOf(step.status)!==-1)return;var title=(step.title||checkId.replace(/-/g,' '));addRecommendation(recommendations,{type:'evidence-gap',priority:'medium',score:50,playlistId:session.data.playlistId,sessionId:session.id,checkId:checkId,title:'Collect evidence: '+title,reason:'The latest validation session for this playlist has no terminal evidence-backed result for this check.',nextTest:step.result||'Run this validation step and capture its required evidence.',evidenceRefs:unique(step.evidenceRefs)});});});
 behaviour.signals.newErrorStatusPatterns.forEach(function(change){addRecommendation(recommendations,{type:'new-http-error-pattern',priority:'high',score:85,playlistId:null,sessionId:null,checkId:null,title:'Investigate newly observed HTTP error status',reason:'A previously unseen 4xx/5xx status appeared for an observed endpoint pattern. This is a change signal, not a confirmed root cause.',nextTest:'Capture the same endpoint again and compare status, response metadata and redacted request context.',evidenceRefs:arr(change.evidenceRefs)});});
 if(behaviour.signals.playlistShapeChanges.length)addRecommendation(recommendations,{type:'playlist-shape-change',priority:'medium',score:60,playlistId:null,sessionId:null,checkId:null,title:'Validate changed playlist structure',reason:'A playlist structure not present in the previous learning snapshot has appeared.',nextTest:'Capture and parse the new playlist response; compare variants, encryption methods and rendition declarations.',evidenceRefs:arr(learning.evidenceRefs)});
 var unknowns=arr(candidate.unknowns);
 unknowns.forEach(function(text){unresolved.push({type:'candidate-unknown',severity:'info',confidence:'unknown',playlistId:null,title:String(text),evidenceRefs:[],nextTest:'Design a controlled validation that directly addresses this unknown.'});});
 if(!sessions.length)addRecommendation(recommendations,{type:'first-validation',priority:'medium',score:45,playlistId:null,sessionId:null,checkId:null,title:'Start a playlist-scoped validation session',reason:'No regression session exists yet, so provider reliability and diagnostics have no validation baseline.',nextTest:'Capture a playlist response, associate it with this provider, and start the guided regression session.',evidenceRefs:[]});
 recommendations.sort(function(a,b){return b.score-a.score||String(a.playlistId||'').localeCompare(String(b.playlistId||''))||a.title.localeCompare(b.title);});
 recommendations=recommendations.slice(0,10);
 var hostList=unique(patterns.map(function(p){return p.host;})),repeatable=patterns.filter(function(p){return Number(p.captureCount)>1;});
 var candidateStage='insufficient-evidence';if(candidate.status==='candidate-ready')candidateStage=candidate.promotionStatus==='regression-verified'?'regression-verified-awaiting-review':'candidate-ready-awaiting-regression-proof';
 var result={knowledgeVersion:2,workspaceId:provider.data.workspaceId||null,providerId:provider.id,providerKey:provider.data.providerKey||null,providerName:provider.data.name||provider.data.providerKey||provider.id,generatedAt:new Date().toISOString(),
  behaviour:behaviour,capabilities:capabilities,
  learning:{status:learning.requestCount?'observed':'no-observations',requestCount:Number(learning.requestCount)||0,resourceCount:Number(learning.resourceCount)||0,captureCount:Number(learning.captureCount)||0,episodeCount:Number(learning.episodeCount)||0,hostCount:hostList.length,hosts:hostList,endpointPatternCount:patterns.length,repeatablePatternCount:repeatable.length,patterns:patterns.slice(0,30),playlistPatternCount:playlistPatterns.length,playlistPatterns:playlistPatterns.slice(0,20),evidenceRefs:unique(learning.evidenceRefs)},
  reliability:{rating:reliability.rating||'insufficient-evidence',label:reliability.label||'insufficient evidence',confidence:reliability.confidence||'low',score:reliability.score===undefined?null:reliability.score,metrics:reliability.metrics||{},playlistScopes:arr(reliability.playlistScopes)},
  diagnostics:{status:diagnostics.status||'not-built',confirmed:confirmed.length,likely:likely.length,findings:findings.map(function(f){return {type:f.type,confidence:f.confidence,severity:f.severity,title:f.title,playlistId:f.playlistId,sessionId:f.sessionId,evidenceRefs:unique(f.evidenceRefs),nextTest:f.nextTest};})},
  recovery:{summary:recovery.summary||{totalAttempts:0,open:0,verifiedImprovements:0,notRecovered:0,needsFollowUp:0},playbook:playbook,attempts:attempts.slice(0,30)},
  candidate:{status:candidate.status||'not-generated',promotionStatus:candidate.promotionStatus||'not-evaluated',stage:candidateStage,regressionProof:candidate.regressionProof||null,confidence:candidate.confidence||'low',unknowns:unknowns,evidenceRefs:unique(candidate.evidenceRefs)},
  validation:{latestPlaylistCount:sessions.length,playlists:sessions.map(function(s){return {playlistId:s.data.playlistId,sessionId:s.id,status:s.data.status,steps:arr(s.data.steps).map(function(x){return {checkId:x.checkId,status:x.status,evidenceRefs:unique(x.evidenceRefs)};})};})},
  unresolved:unresolved,recommendations:recommendations,evidenceRefs:unique([].concat(arr(learning.evidenceRefs),arr(reliability.evidenceRefs),arr(diagnostics.evidenceRefs),arr(candidate.evidenceRefs),attempts.reduce(function(a,x){return a.concat(arr(x.evidenceRefs));},[]))),
  freshness:{status:'current',changedSources:[],sourceCount:0},operatingRules:{providerAndPlaylistScopesPreserved:true,rawEvidenceDuplicated:false,recommendationsExecuteAutomatically:false,adapterActivated:false,networkRequestsIssued:false}
 };
 result.fingerprint=JSON.stringify({providerId:result.providerId,behaviour:result.behaviour,capabilities:result.capabilities,learning:[result.learning.requestCount,result.learning.captureCount,result.learning.episodeCount,result.learning.patterns.map(function(p){return [p.key,p.occurrences,p.captureCount,p.statuses];})],reliability:result.reliability,diagnostics:result.diagnostics.findings,recovery:result.recovery.attempts.map(function(a){return [a.id,a.status,a.afterSessionId];}),candidate:[result.candidate.status,result.candidate.promotionStatus,result.candidate.unknowns],validation:result.validation,capabilities:result.capabilities,recommendations:result.recommendations});
 return result;
}
function build(repository,workspaceId,providerId){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecord!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),provider=records.filter(function(r){return r.kind==='provider'&&r.id===providerId;})[0];if(!provider)throw new Error('Provider profile not found.');
  var types=['stx-provider-learning-v1','stx-provider-reliability-v1','stx-provider-diagnostics-v1','stx-provider-recovery-intelligence-v1','stx-provider-adapter-candidate-v1'];
  var keys=['learning','reliability','diagnostics','recovery','candidate'],inputs={};
  types.forEach(function(type,index){var found=latest(records,type,providerId);inputs[keys[index]]=found&&found.data||{};});
  var data=derive(records,provider,inputs);data.workspaceId=workspaceId;data.analysisType='stx-provider-knowledge-v1';
  var sourceTypes=[['learning','stx-provider-learning-v1'],['reliability','stx-provider-reliability-v1'],['diagnostics','stx-provider-diagnostics-v1'],['recovery','stx-provider-recovery-intelligence-v1'],['candidate','stx-provider-adapter-candidate-v1'],['regressionPlan','stx-provider-regression-plan-v1']];
  data.sourceState=sourceTypes.map(function(pair){var source=latest(records,pair[1],providerId);return {name:pair[0],recordId:source&&source.id||null,fingerprint:source&&source.data&&source.data.fingerprint||null,updatedAt:source&&source.data&&(source.data.updatedAt||source.data.generatedAt)||source&&source.updatedAt||null};});
  var prior=latest(records,data.analysisType,providerId),previousSources=prior&&prior.data.sourceState||[];
  var changedSources=data.sourceState.filter(function(source){var oldSource=previousSources.filter(function(x){return x.name===source.name;})[0];return !oldSource||oldSource.recordId!==source.recordId||oldSource.fingerprint!==source.fingerprint;}).map(function(source){return source.name;});
  data.freshness={status:!prior?'initialized':changedSources.length?'refreshed':'current',changedSources:changedSources,sourceCount:data.sourceState.length,previousKnowledgeId:prior&&prior.id||null};
  data.fingerprint=JSON.stringify([data.fingerprint,data.sourceState,data.candidate.stage]);
  if(prior&&prior.data.fingerprint===data.fingerprint)return {status:'unchanged',provider:provider,report:prior,data:prior.data};
  var record=Contracts.createRecord('analysis',data,{id:prior&&prior.id,createdAt:prior&&prior.createdAt});
  return repository.saveRecord(record).then(function(saved){
   var event=typeof repository.appendEvent==='function'?Contracts.createEvent('provider.knowledge-updated',{knowledgeId:saved.id,recommendationCount:data.recommendations.length,unresolvedCount:data.unresolved.length,fingerprint:data.fingerprint},{workspaceId:workspaceId,providerId:providerId,producer:{runtime:'lab',module:'stx-provider-knowledge',version:'1'}}):null;
   return Promise.resolve(event&&repository.appendEvent(event)).then(function(){return {status:prior?'updated':'built',provider:provider,report:saved,data:saved.data};});
  });
 });
}
return {derive:derive,deriveCapabilities:deriveCapabilities,build:build,latestSessions:latestSessions};
});
