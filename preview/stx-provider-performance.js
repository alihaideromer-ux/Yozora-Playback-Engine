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
 var scopes=arr(result&&result.scopes).filter(function(row){return (!providerId||row.providerId===providerId)&&(!playlistId||row.playlistId===playlistId);});
 var days={};
 scopes.forEach(function(row){arr(row.trend).forEach(function(item){var d=days[item.date];if(!d)d=days[item.date]={date:item.date,resolutionAttempts:0,resolutionResolved:0,resolutionFailed:0,playbackSessions:0,playbackStarted:0,mediaReady:0,recovery:0,errors:0};['resolutionAttempts','resolutionResolved','resolutionFailed','playbackSessions','playbackStarted','mediaReady','recovery','errors'].forEach(function(key){d[key]+=Number(item[key]||0);});});});
 return {scopes:scopes,trend:Object.keys(days).sort().map(function(k){return days[k];}),empty:scopes.length===0};
}
return {historicalPerformance:historicalPerformance,filterPerformance:filterPerformance};
});
