(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){Contracts=require('../src/stx-contracts');module.exports=factory(Contracts);}
else root.STXProviderRegressionReport=factory(root.STXContracts);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function unique(v){var seen={};return arr(v).filter(function(x){if(!x||seen[x])return false;seen[x]=true;return true;});}
function statusMap(session){var map={};arr(session&&session.data&&session.data.steps).forEach(function(s){map[s.checkId]=s;});return map;}
function compare(current,previous){
 if(!current||!current.data)return {status:'invalid-current',message:'A current regression session is required.'};
 if(!previous)return {status:'first-session',comparable:false,message:'No earlier provider session is available for comparison.',currentSessionId:current.id,providerId:current.data.providerId,playlistId:current.data.playlistId,findings:[],newEvidenceRefs:[]};
 if(previous.data.providerId!==current.data.providerId)return {status:'not-comparable',comparable:false,reason:'provider-mismatch',message:'Sessions belong to different providers.',currentSessionId:current.id,previousSessionId:previous.id,findings:[],newEvidenceRefs:[]};
 if(!current.data.playlistId||previous.data.playlistId!==current.data.playlistId)return {status:'not-comparable',comparable:false,reason:'playlist-mismatch',message:'Sessions use different playlist identities; cross-playlist comparison is blocked.',currentSessionId:current.id,previousSessionId:previous.id,playlistId:current.data.playlistId,previousPlaylistId:previous.data.playlistId,findings:[],newEvidenceRefs:[]};
 var now=statusMap(current),before=statusMap(previous),ids=unique(Object.keys(now).concat(Object.keys(before))),findings=[];
 ids.forEach(function(id){
  var a=before[id],b=now[id],from=a&&a.status||'missing',to=b&&b.status||'missing',change='unchanged';
  if(from!==to){
   if(to==='passed'&&from!=='passed')change='recovered';
   else if(from==='passed'&&to!=='passed')change='regressed';
   else if(from==='failed'&&to==='passed')change='recovered';
   else if(from==='not-applicable'&&to!=='not-applicable')change='scope-changed';
   else if(to==='failed')change='new-failure';
   else if(to==='not-applicable')change='not-applicable';
   else change='status-changed';
  }
  var oldRefs=arr(a&&a.evidenceRefs),newRefs=arr(b&&b.evidenceRefs);
  var added=newRefs.filter(function(ref){return oldRefs.indexOf(ref)===-1;});
  if(change!=='unchanged'||added.length)findings.push({checkId:id,title:b&&b.title||a&&a.title||id,previousStatus:from,currentStatus:to,change:change,newEvidenceRefs:added,previousEvidenceRefs:oldRefs,currentEvidenceRefs:newRefs});
 });
 var previousRefs=unique(arr(previous.data.steps).reduce(function(a,s){return a.concat(arr(s.evidenceRefs));},[]));
 var currentRefs=unique(arr(current.data.steps).reduce(function(a,s){return a.concat(arr(s.evidenceRefs));},[]));
 var newEvidenceRefs=currentRefs.filter(function(ref){return previousRefs.indexOf(ref)===-1;});
 var counts={regressed:findings.filter(function(f){return f.change==='regressed'||f.change==='new-failure';}).length,recovered:findings.filter(function(f){return f.change==='recovered';}).length,unchanged:ids.filter(function(id){return now[id]&&before[id]&&now[id].status===before[id].status;}).length,newEvidence:newEvidenceRefs.length,changed:findings.length};
 return {status:'compared',comparable:true,currentSessionId:current.id,previousSessionId:previous.id,providerId:current.data.providerId,playlistId:current.data.playlistId,findings:findings,newEvidenceRefs:newEvidenceRefs,summary:counts,comparedAt:new Date().toISOString()};
}
function build(repository,workspaceId,sessionId){
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),current=records.filter(function(r){return r.kind==='analysis'&&r.id===sessionId&&r.data&&r.data.analysisType==='stx-provider-regression-session-v1';})[0];
  if(!current)return {status:'not-found',message:'Current regression session was not found.'};
  var sessions=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-regression-session-v1'&&r.data.providerId===current.data.providerId&&r.data.playlistId===current.data.playlistId&&r.id!==current.id&&String(r.data.startedAt||r.createdAt)<String(current.data.startedAt||current.createdAt);}).sort(function(a,b){return String(b.data.startedAt||b.createdAt).localeCompare(String(a.data.startedAt||a.createdAt));});
  var previous=sessions[0]||null,result=compare(current,previous);
  var data=Object.assign({analysisType:'stx-provider-regression-report-v1',reportVersion:1,workspaceId:workspaceId,createdAt:new Date().toISOString()},result);
  data.fingerprint=JSON.stringify({currentSessionId:data.currentSessionId,previousSessionId:data.previousSessionId||null,status:data.status,findings:data.findings.map(function(f){return [f.checkId,f.previousStatus,f.currentStatus,f.change,f.newEvidenceRefs];}),newEvidenceRefs:data.newEvidenceRefs});
  var existing=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-regression-report-v1'&&r.data.currentSessionId===current.id&&r.data.previousSessionId===(previous&&previous.id||null);})[0];
  if(existing&&existing.data.fingerprint===data.fingerprint)return {status:'unchanged',report:existing,data:existing.data};
  var record=Contracts.createRecord('analysis',data,existing?{id:existing.id,createdAt:existing.createdAt}:undefined);
  return repository.saveRecord(record).then(function(saved){
   if(typeof repository.appendEvent!=='function')return {status:existing?'updated':'created',report:saved,data:saved.data};
   var event=Contracts.createEvent('provider.regression-report-generated',{reportId:saved.id,currentSessionId:current.id,previousSessionId:previous&&previous.id||null,status:data.status,fingerprint:data.fingerprint},{workspaceId:workspaceId,providerId:current.data.providerId,producer:{runtime:'lab',module:'stx-provider-regression-report',version:'1'}});
   return repository.appendEvent(event).then(function(){return {status:existing?'updated':'created',report:saved,data:saved.data};});
  });
 });
}
return {compare:compare,build:build};
});
