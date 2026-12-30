(function(root,factory){
'use strict';
var api=factory();
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.STXWorkspaceTimeline=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
function safeValue(value,key,depth){
 key=String(key||'');
 if(/token|cookie|authorization|password|secret|signature|signed|credential|api.?key|body|headers|rawurl/i.test(key))return '[redacted]';
 if(depth>5)return '[depth limited]';
 if(value===null||value===undefined||typeof value==='number'||typeof value==='boolean')return value;
 if(typeof value==='string'){
  var text=value.slice(0,1000);
  return text.replace(/https?:\/\/[^\s"'<>]+/gi,function(raw){
   try{var url=new URL(raw);return url.origin+url.pathname+(url.search?'?[query redacted]':'');}catch(ignore){return '[URL redacted]';}
  });
 }
 if(Array.isArray(value))return value.slice(0,30).map(function(item){return safeValue(item,'',depth+1);});
 if(typeof value==='object'){
  var result={},keys=Object.keys(value).slice(0,50);
  keys.forEach(function(name){result[name]=safeValue(value[name],name,depth+1);});
  if(Object.keys(value).length>keys.length)result._truncated='Additional fields omitted';
  return result;
 }
 return String(value).slice(0,300);
}
function classifyEvent(event){
 var kind=String(event&&event.kind||'').toLowerCase();
 if(/error|failed|failure|timeout|rejected/.test(kind))return 'errors';
 if(/finding|analysis|diagnostic|blueprint|inspected|parsed/.test(kind))return 'analysis';
 if(/updated|changed|linked|observed|recorded|refreshed|health/.test(kind))return 'changes';
 if(/created|started|registered|ingested|captured|resolved|added|imported/.test(kind))return 'new';
 return 'other';
}
function selectEvents(events,workspaceId,playlistId,limit,filter){
 var all=(Array.isArray(events)?events:[]).filter(function(event){
  return event&&event.workspaceId===workspaceId&&(!event.playlistId||event.playlistId===playlistId);
 });
 var filtered=all.filter(function(event){return !filter||filter==='all'||classifyEvent(event)===filter;});
 filtered.sort(function(a,b){return String(b.occurredAt||'').localeCompare(String(a.occurredAt||''));});
 var groups={};
 filtered.forEach(function(event){var key=event.correlationId||event.eventId||'uncorrelated';groups[key]=true;});
 var maximum=Number.isInteger(limit)&&limit>0?limit:100;
 return {total:filtered.length,overallTotal:all.length,correlationCount:Object.keys(groups).length,items:filtered.slice(0,maximum)};
}
function safeEvent(event){
 event=event||{};
 return {
  eventId:event.eventId||null,kind:event.kind||'unknown event',occurredAt:event.occurredAt||null,
  correlationId:event.correlationId||null,causationId:event.causationId||null,
  workspaceId:event.workspaceId||null,playlistId:event.playlistId||null,
  providerId:event.providerId||null,sourceId:event.sourceId||null,
  resourceId:event.resourceId||null,requestId:event.requestId||null,
  playbackSessionId:event.playbackSessionId||null,producer:event.producer||null,
  payload:safeValue(event.payload||{},'payload',0)
 };
}
return {selectEvents:selectEvents,safeEvent:safeEvent,classifyEvent:classifyEvent};
});