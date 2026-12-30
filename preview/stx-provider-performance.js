(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.STXProviderPerformance=factory();
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function validTime(value){var n=Date.parse(value||'');return isFinite(n)?new Date(n).toISOString():null;}
function day(value){var stamp=validTime(value);return stamp?stamp.slice(0,10):null;}
function historicalPerformance(records){
 records=arr(records);
 var providers={},groups={},trend={};
 records.forEach(function(r){
  if(r&&r.kind==='provider'&&r.data&&r.data.identityStatus!=='merged')providers[r.id]=r.data.name||r.data.providerKey||r.id;
 });
 function group(providerId,playlistId){
  if(!providerId||!playlistId)return null;
  var key=JSON.stringify([providerId,playlistId]);
  if(!groups[key])groups[key]={providerId:providerId,providerName:providers[providerId]||providerId,playlistId:playlistId,resolutionAttempts:0,resolutionResolved:0,resolutionFailed:0,resolutionUnknown:0,playbackSessions:0,playbackStartedSessions:0,mediaReadyEvents:0,recoveryEvents:0,seekEvents:0,qualitySwitchEvents:0,errorEvents:0,lastObservedAt:null,evidenceRefs:[],_resolutionKnown:0,_days:{}};
  return groups[key];
 }
 function touch(row,stamp,ref){
  var iso=validTime(stamp);
  if(iso&&(!row.lastObservedAt||iso>row.lastObservedAt))row.lastObservedAt=iso;
  if(ref&&row.evidenceRefs.indexOf(ref)===-1)row.evidenceRefs.push(ref);
  var key=day(stamp);
  if(key){if(!row._days[key])row._days[key]={date:key,resolutionAttempts:0,resolutionResolved:0,resolutionFailed:0,playbackSessions:0,playbackStarted:0,mediaReady:0,recovery:0,errors:0};if(!trend[key])trend[key]={date:key,resolutionAttempts:0,resolutionResolved:0,resolutionFailed:0,playbackSessions:0,playbackStarted:0,mediaReady:0,recovery:0,errors:0};}
  return key;
 }
 records.forEach(function(r){
  if(!r||!r.data||r.data.synthetic===true)return;
  var d=r.data,row,key,stamp=r.createdAt||r.updatedAt||d.timestamp||d.occurredAt;
  if(r.kind==='request'&&d.evidenceType==='provider-source-resolution'){
   row=group(d.providerId,d.playlistId);if(!row)return;
   row.resolutionAttempts++;key=touch(row,stamp,r.id);
   if(d.ok===true){row.resolutionResolved++;row._resolutionKnown++;if(key){row._days[key].resolutionResolved++;trend[key].resolutionResolved++;}}
   else if(d.ok===false){row.resolutionFailed++;row._resolutionKnown++;if(key){row._days[key].resolutionFailed++;trend[key].resolutionFailed++;}}
   if(key){row._days[key].resolutionAttempts++;trend[key].resolutionAttempts++;}
   if(d.ok!==true&&d.ok!==false)row.resolutionUnknown++;
  }
  if(r.kind==='playback-session'){
   row=group(d.providerId,d.playlistId);if(!row)return;
   row.playbackSessions++;key=touch(row,stamp,r.id);if(key){row._days[key].playbackSessions++;trend[key].playbackSessions++;}
   var events=arr(d.events),started=false;
   events.forEach(function(e){
    var name=String(e&&e.name||''),eventStamp=e&&(e.timestamp||e.at||e.occurredAt)||stamp,eventDay=day(eventStamp);
    if(eventDay){touch(row,eventStamp,r.id);}
    if(name==='playback-started'){started=true;if(eventDay){row._days[eventDay].playbackStarted++;trend[eventDay].playbackStarted++;}}
    else if(name==='canplay'){row.mediaReadyEvents++;if(eventDay){row._days[eventDay].mediaReady++;trend[eventDay].mediaReady++;}}
    else if(name==='playback-recovered'){row.recoveryEvents++;if(eventDay){row._days[eventDay].recovery++;trend[eventDay].recovery++;}}
    else if(name==='seeked')row.seekEvents++;
    else if(name==='quality-switched')row.qualitySwitchEvents++;
    else if(name==='playback-error'||name==='error'){row.errorEvents++;if(eventDay){row._days[eventDay].errors++;trend[eventDay].errors++;}}
   });
   if(started)row.playbackStartedSessions++;
  }
 });
 var rows=Object.keys(groups).map(function(key){
  var r=groups[key],known=r._resolutionKnown;
  r.resolutionSuccessRate=known?Math.round(r.resolutionResolved/known*1000)/10:null;
  r.playbackStartRate=r.playbackSessions?Math.round(r.playbackStartedSessions/r.playbackSessions*1000)/10:null;
  r.resolutionOutcomeCount=known;
  r.trend=Object.keys(r._days).sort().map(function(k){return r._days[k];});
  delete r._days;delete r._resolutionKnown;
  return r;
 });
 rows.sort(function(a,b){return String(a.providerName).localeCompare(String(b.providerName))||String(a.playlistId).localeCompare(String(b.playlistId));});
 return {version:1,scopes:rows,trend:Object.keys(trend).sort().map(function(k){return trend[k];}),method:'Exact provider ID + exact playlist ID. Synthetic records are excluded. Resolution success rate uses only explicit true/false outcomes; unknown attempts are excluded from that denominator. Playback-start rate is sessions with an explicit playback-started event divided by recorded sessions. Recovery is shown as an event count because no recovery-attempt denominator is defined. Missing events are not failures.',empty:rows.length===0};
}
function filterPerformance(result,providerId,playlistId){
 var scopes=arr(result&&result.scopes).filter(function(row){return (!providerId||row.providerId===providerId)&&(!playlistId||row.playlistId===playlistId);}),days={};
 scopes.forEach(function(row){arr(row.trend).forEach(function(item){var d=days[item.date];if(!d)d=days[item.date]={date:item.date,resolutionAttempts:0,resolutionResolved:0,resolutionFailed:0,playbackSessions:0,playbackStarted:0,mediaReady:0,recovery:0,errors:0};['resolutionAttempts','resolutionResolved','resolutionFailed','playbackSessions','playbackStarted','mediaReady','recovery','errors'].forEach(function(key){d[key]+=Number(item[key]||0);});});});
 return {scopes:scopes,trend:Object.keys(days).sort().map(function(k){return days[k];}),empty:scopes.length===0};
}
function comparePerformancePeriods(result,options){
 options=options||{};var windowDays=Math.max(2,Number(options.windowDays)||7),minSamples=Math.max(1,Number(options.minSamples)||3),threshold=Math.max(0,Number(options.thresholdPoints)||10),scopes=arr(result&&result.scopes),out=[];
 scopes.forEach(function(scope){
  var days=arr(scope.trend).filter(function(x){return x&&/^\\d{4}-\\d{2}-\\d{2}$/.test(x.date);}).sort(function(a,b){return a.date.localeCompare(b.date);});
  if(!days.length)return;var latest=Date.parse(days[days.length-1].date+'T00:00:00Z'),dayMs=86400000,currentStart=latest-(windowDays-1)*dayMs,previousStart=currentStart-windowDays*dayMs;
  function aggregate(start,end){var x={resolutionResolved:0,resolutionFailed:0,playbackSessions:0,playbackStarted:0,errors:0,dates:[],evidenceRefs:[]};days.forEach(function(d){var t=Date.parse(d.date+'T00:00:00Z');if(t>=start&&t<=end){x.dates.push(d.date);x.resolutionResolved+=Number(d.resolutionResolved||0);x.resolutionFailed+=Number(d.resolutionFailed||0);x.playbackSessions+=Number(d.playbackSessions||0);x.playbackStarted+=Number(d.playbackStarted||0);x.errors+=Number(d.errors||0);}});return x;}
  var prev=aggregate(previousStart,currentStart-dayMs),curr=aggregate(currentStart,latest),metrics=[];
  function metric(name,a,b,denA,denB){var enough=denA>=minSamples&&denB>=minSamples,delta=enough?Math.round((b-a)*10)/10:null;metrics.push({name:name,previous:a,current:b,previousSample:denA,currentSample:denB,delta:delta,status:!enough?'insufficient-evidence':delta>=threshold?'improvement':delta<=-threshold?'deterioration':'stable'});}
  var prevKnown=prev.resolutionResolved+prev.resolutionFailed,currKnown=curr.resolutionResolved+curr.resolutionFailed;
  if(prevKnown||currKnown)metric('Resolution success rate',prevKnown?prev.resolutionResolved/prevKnown*100:null,currKnown?curr.resolutionResolved/currKnown*100:null,prevKnown,currKnown);
  if(prev.playbackSessions||curr.playbackSessions)metric('Playback-start rate',prev.playbackSessions?prev.playbackStarted/prev.playbackSessions*100:null,curr.playbackSessions?curr.playbackStarted/curr.playbackSessions*100:null,prev.playbackSessions,curr.playbackSessions);
  metrics.forEach(function(m){if(m.previous===null||m.current===null)m.status='insufficient-evidence';});
  out.push({providerId:scope.providerId,providerName:scope.providerName,playlistId:scope.playlistId,previousWindow:{start:new Date(previousStart).toISOString().slice(0,10),end:new Date(currentStart-dayMs).toISOString().slice(0,10)},currentWindow:{start:new Date(currentStart).toISOString().slice(0,10),end:new Date(latest).toISOString().slice(0,10)},metrics:metrics,evidenceRefs:arr(scope.evidenceRefs),lastObservedAt:scope.lastObservedAt||null,method:'Consecutive calendar windows anchored to this exact scope’s latest observed day. Rates use explicit denominators; synthetic records were excluded upstream. Temporal change does not establish causality.'});
 });return {scopes:out,windowDays:windowDays,minSamples:minSamples,thresholdPoints:threshold};
}
return {historicalPerformance:historicalPerformance,filterPerformance:filterPerformance,comparePerformancePeriods:comparePerformancePeriods};
});
