(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');module.exports=factory(Contracts);}
else root.STXProviderRecovery=factory(root.STXContracts);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function unique(v){var seen={};return arr(v).filter(function(x){if(!x||seen[x])return false;seen[x]=true;return true;});}
function time(r){return String(r&&r.data&&(r.data.startedAt||r.data.updatedAt)||r&&r.createdAt||'');}
var CHECK_BY_DIAG={
 'resolver-failure':'fresh-resolution',
 'request-context-failure':'auth-context',
 'request-context-suspected':'auth-context',
 'playlist-retrieval-failure':'playlist-retrieval',
 'media-delivery-failure':'media-delivery',
 'proxy-fragment-compatibility':'media-delivery',
 'subtitle-delivery-failure':'subtitle-delivery',
 'playback-resilience-failure':'playback-resilience'
};
function step(session,checkId){return arr(session&&session.data&&session.data.steps).filter(function(s){return s.checkId===checkId;})[0]||null;}
function sessionsFor(records,providerId,playlistId){return records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-regression-session-v1'&&r.data.providerId===providerId&&r.data.playlistId===playlistId;}).sort(function(a,b){return time(a).localeCompare(time(b));});}
function evaluate(attempt,before,after){
 var d=attempt.data||{},checkId=d.checkId,b=step(before,checkId),a=step(after,checkId);
 if(!before||!after)return {status:'needs-follow-up',reason:'A before and after validation session are required.'};
 if(before.data.providerId!==d.providerId||after.data.providerId!==d.providerId)return {status:'not-comparable',reason:'Provider identity does not match the recovery attempt.'};
 if(before.data.playlistId!==d.playlistId||after.data.playlistId!==d.playlistId)return {status:'not-comparable',reason:'Playlist identity does not match the recovery attempt.'};
 if(time(after)<=time(before))return {status:'needs-follow-up',reason:'The follow-up session must be newer than the baseline session.'};
 if(!b||b.status!=='failed'||!arr(b.evidenceRefs).length)return {status:'baseline-unverified',reason:'The baseline check must be explicitly failed with linked evidence.'};
 if(!a||a.status!=='passed'||!arr(a.evidenceRefs).length){
  if(a&&a.status==='failed'&&arr(a.evidenceRefs).length)return {status:'not-recovered',reason:'The same check failed again with linked evidence.',beforeEvidenceRefs:unique(b.evidenceRefs),afterEvidenceRefs:unique(a.evidenceRefs)};
  return {status:'needs-follow-up',reason:'The follow-up check is not yet passed with linked evidence.',beforeEvidenceRefs:unique(b.evidenceRefs),afterEvidenceRefs:unique(a&&a.evidenceRefs)};
 }
 return {status:'verified-improvement',reason:'The same check changed from evidence-backed failure to evidence-backed pass on the same provider and playlist. This is an observed recovery association, not proof that the recorded action alone caused it.',beforeEvidenceRefs:unique(b.evidenceRefs),afterEvidenceRefs:unique(a.evidenceRefs)};
}
function start(repository,workspaceId,providerId,diagnosis,notes){
 if(!diagnosis||!diagnosis.playlistId||!diagnosis.sessionId||!CHECK_BY_DIAG[diagnosis.type])return Promise.reject(new Error('A supported playlist-scoped diagnosis with a baseline session is required.'));
 if(!String(notes||'').trim())return Promise.reject(new Error('Describe the recovery action before recording it.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),baseline=records.filter(function(r){return r.kind==='analysis'&&r.id===diagnosis.sessionId&&r.data&&r.data.analysisType==='stx-provider-regression-session-v1';})[0];
  if(!baseline||baseline.data.providerId!==providerId||baseline.data.playlistId!==diagnosis.playlistId)throw new Error('The baseline session does not match this provider and playlist.');
  var checkId=CHECK_BY_DIAG[diagnosis.type],baseStep=step(baseline,checkId);
  if(!baseStep||baseStep.status!=='failed'||!arr(baseStep.evidenceRefs).length)throw new Error('A recovery attempt can only start from an evidence-backed failed check.');
  var now=new Date().toISOString(),data={analysisType:'stx-provider-recovery-attempt-v1',recoveryVersion:1,workspaceId:workspaceId,providerId:providerId,playlistId:diagnosis.playlistId,diagnosisType:diagnosis.type,diagnosisTitle:diagnosis.title||diagnosis.type,diagnosisEvidenceRefs:unique(diagnosis.evidenceRefs),checkId:checkId,beforeSessionId:baseline.id,afterSessionId:null,actionNotes:String(notes).trim(),recommendation:diagnosis.nextTest||'',status:'attempt-open',startedAt:now,updatedAt:now,evaluation:null,safety:{networkRequestsIssued:false,adapterActivated:false,rawEvidenceModified:false}};
  data.fingerprint=JSON.stringify([providerId,data.playlistId,data.diagnosisType,baseline.id,data.actionNotes]);
  var existing=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType===data.analysisType&&r.data.fingerprint===data.fingerprint;})[0];
  if(existing)return {status:'unchanged',attempt:existing,data:existing.data};
  var record=Contracts.createRecord('analysis',data);
  return repository.saveRecord(record).then(function(saved){
   if(typeof repository.appendEvent!=='function')return {status:'created',attempt:saved,data:saved.data};
   var event=Contracts.createEvent('provider.recovery-attempt-started',{attemptId:saved.id,playlistId:data.playlistId,checkId:checkId,diagnosisType:data.diagnosisType},{workspaceId:workspaceId,providerId:providerId,playlistId:data.playlistId,producer:{runtime:'lab',module:'stx-provider-recovery',version:'1'}});
   return repository.appendEvent(event).then(function(){return {status:'created',attempt:saved,data:saved.data};});
  });
 });
}
function evaluateLatest(repository,workspaceId,attemptId){
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),attempt=records.filter(function(r){return r.kind==='analysis'&&r.id===attemptId&&r.data&&r.data.analysisType==='stx-provider-recovery-attempt-v1';})[0];
  if(!attempt)return {status:'not-found',message:'Recovery attempt not found.'};
  var d=attempt.data;if(d.status==='verified-improvement'||d.status==='not-recovered')return {status:'unchanged',attempt:attempt,data:d};
  var sessions=sessionsFor(records,d.providerId,d.playlistId),before=records.filter(function(r){return r.kind==='analysis'&&r.id===d.beforeSessionId;})[0];
  var after=sessions.filter(function(s){return time(s)>time(before);}).slice(-1)[0]||null;
  if(!after)return {status:'needs-follow-up',attempt:attempt,data:d,message:'No newer validation session exists for this exact playlist.'};
  var outcome=evaluate(attempt,before,after),next=Object.assign({},d,{afterSessionId:after.id,evaluation:outcome,status:outcome.status,updatedAt:new Date().toISOString()});
  next.fingerprint=JSON.stringify([d.fingerprint,outcome.status,after.id,outcome.beforeEvidenceRefs||[],outcome.afterEvidenceRefs||[]]);
  var updated=Contracts.createRecord('analysis',next,{id:attempt.id,createdAt:attempt.createdAt});
  return repository.saveRecord(updated).then(function(saved){
   if(typeof repository.appendEvent!=='function')return {status:'updated',attempt:saved,data:saved.data};
   var event=Contracts.createEvent('provider.recovery-attempt-evaluated',{attemptId:saved.id,afterSessionId:after.id,outcome:outcome.status,checkId:d.checkId},{workspaceId:workspaceId,providerId:d.providerId,playlistId:d.playlistId,producer:{runtime:'lab',module:'stx-provider-recovery',version:'1'}});
   return repository.appendEvent(event).then(function(){return {status:'updated',attempt:saved,data:saved.data};});
  });
 });
}
function build(repository,workspaceId,providerId){
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),attempts=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-recovery-attempt-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return time(b).localeCompare(time(a));});
  var effective=attempts.filter(function(a){return a.data.status==='verified-improvement';}),groups={};
  effective.forEach(function(a){var key=a.data.diagnosisType+'|'+a.data.checkId,group=groups[key]||(groups[key]={diagnosisType:a.data.diagnosisType,checkId:a.data.checkId,verifiedAttempts:0,verifiedImprovements:0,playlists:[],actionNotes:[],evidenceRefs:[]});group.verifiedImprovements++;group.verifiedAttempts++;group.playlists.push(a.data.playlistId);group.actionNotes.push(a.data.actionNotes);group.evidenceRefs=group.evidenceRefs.concat(a.data.evaluation.beforeEvidenceRefs||[],a.data.evaluation.afterEvidenceRefs||[]);});
  Object.keys(groups).forEach(function(k){groups[k].playlists=unique(groups[k].playlists);groups[k].actionNotes=unique(groups[k].actionNotes);groups[k].evidenceRefs=unique(groups[k].evidenceRefs);});
  var data={analysisType:'stx-provider-recovery-intelligence-v1',recoveryVersion:1,workspaceId:workspaceId,providerId:providerId,attempts:attempts.map(function(a){return {id:a.id,playlistId:a.data.playlistId,diagnosisType:a.data.diagnosisType,diagnosisTitle:a.data.diagnosisTitle,checkId:a.data.checkId,beforeSessionId:a.data.beforeSessionId,afterSessionId:a.data.afterSessionId,actionNotes:a.data.actionNotes,recommendation:a.data.recommendation,status:a.data.status,evaluation:a.data.evaluation,evidenceRefs:unique(arr(a.data.diagnosisEvidenceRefs).concat(arr(a.data.evaluation&&a.data.evaluation.beforeEvidenceRefs),arr(a.data.evaluation&&a.data.evaluation.afterEvidenceRefs)))};}),playbook:Object.keys(groups).map(function(k){return groups[k];}),summary:{totalAttempts:attempts.length,open:attempts.filter(function(a){return a.data.status==='attempt-open';}).length,verifiedImprovements:effective.length,notRecovered:attempts.filter(function(a){return a.data.status==='not-recovered';}).length,needsFollowUp:attempts.filter(function(a){return ['attempt-open','needs-follow-up','baseline-unverified'].indexOf(a.data.status)>=0;}).length},notice:'Only same-provider, same-playlist, evidence-backed failed-to-passed transitions enter the playbook. Recorded actions are associated with outcomes, not proven causal fixes.',generatedAt:new Date().toISOString()};
  data.fingerprint=JSON.stringify({attempts:data.attempts.map(function(a){return [a.id,a.status,a.afterSessionId,a.evidenceRefs];}),playbook:data.playbook});
  var prior=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType===data.analysisType&&r.data.providerId===providerId;})[0]||null;
  if(prior&&prior.data.fingerprint===data.fingerprint)return {status:'unchanged',report:prior,data:prior.data};
  var report=Contracts.createRecord('analysis',data,{id:prior&&prior.id,createdAt:prior&&prior.createdAt});
  return repository.saveRecord(report).then(function(saved){return {status:prior?'updated':'built',report:saved,data:saved.data};});
 });
}
return {start:start,evaluate:evaluate,evaluateLatest:evaluateLatest,build:build,checkByDiagnosis:CHECK_BY_DIAG};
});
