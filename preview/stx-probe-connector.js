(function(){
'use strict';
var API='/api/stx-probe/';
var pollTimer=null,importing=false,pairing=false,paired=false;
function $(id){return document.getElementById(id);}
function setStatus(message,good){var el=$('stxProbeStatus');if(el){el.textContent=message;el.dataset.state=good?'good':'bad';}}
function key(){return sessionStorage.getItem('stxProbeKey')||'';}
function makeKey(){var bytes=new Uint8Array(32);crypto.getRandomValues(bytes);return btoa(String.fromCharCode.apply(null,bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
async function api(path,method,body,secret){
 var headers={'content-type':'application/json'};if(secret)headers['X-STX-Probe-Key']=secret;
 var response=await fetch(API+path,{method:method||'GET',headers:headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});
 var data=await response.json();if(!response.ok)throw new Error(data.error||('HTTP '+response.status));return data;
}
function safeUrl(raw){try{var u=new URL(raw);return u.origin+u.pathname+(u.search?'?'+Array.from(u.searchParams.keys()).join('&'):'');}catch(e){return String(raw||'').slice(0,1000);}}
async function importBatch(repo,workspaceId,batch){
 var opened=await repo.openWorkspace(workspaceId),priorRequests=opened.records.filter(function(r){return r.kind==='request'&&r.data&&r.data.probeBatchId===batch.id;}),selectedId=typeof window.stxCurrentPlaylistId==='function'?window.stxCurrentPlaylistId():null,playlist=opened.playlists.filter(function(p){return p.id===selectedId;})[0]||opened.playlists.filter(function(p){return p.id===opened.workspace.data.primaryPlaylistId;})[0]||opened.playlists[0];
 if(!playlist)throw new Error('Selected STX workspace has no playlist.');
 if(priorRequests.length){var priorIds=priorRequests.map(function(r){return r.id;}),priorResources=opened.records.filter(function(r){return r.kind==='resource'&&priorIds.indexOf(r.data.requestId)!==-1;}),priorFindings=opened.records.filter(function(r){return r.kind==='finding'&&Array.isArray(r.data.evidenceRefs)&&r.data.evidenceRefs.some(function(id){return priorIds.indexOf(id)!==-1;});});return {events:batch.events.length,records:priorRequests.length+priorResources.length+priorFindings.length,playlistId:playlist.id,requestIds:priorIds,resourceIds:priorResources.map(function(r){return r.id;}),findingIds:priorFindings.map(function(r){return r.id;})};}
 var records=[],events=[],requestIds=[],resourceIds=[],findingIds=[];
 batch.events.forEach(function(ev){
  var at=ev.time?new Date().toISOString():new Date().toISOString();
  var details=ev.details||{},url=safeUrl(ev.url||''),isPlaylist=ev.type==='API_RESPONSE'&&/^HLS_(MASTER|MEDIA)$/.test(details.classification||''),traffic=window.STXEvidenceIntelligence&&window.STXEvidenceIntelligence.classifyTraffic?window.STXEvidenceIntelligence.classifyTraffic({url:ev.url||'',eventType:ev.type||'',contentType:details.contentType||'',classification:details.classification||''}):{trafficClass:'unknown',confidence:'low',reason:'classifier unavailable',classifierVersion:0};
  var request=STXContracts.createRecord('request',{workspaceId:workspaceId,playlistId:playlist.id,providerKey:(function(){try{return new URL(ev.url).hostname;}catch(e){return 'unknown';}})(),eventType:ev.type||'PROBE_EVENT',method:ev.method||'',url:url,status:Number(details.status)||null,contentType:String(details.contentType||''),trafficClass:traffic.trafficClass,trafficConfidence:traffic.confidence,trafficReason:traffic.reason,trafficClassifierVersion:traffic.classifierVersion,track:ev.track||'UNKNOWN',trackConfidence:ev.trackConfidence||'NONE',probeBatchId:batch.id,observedAt:at,probeDetails:Object.assign({},details,{body:undefined}),synthetic:false});
  records.push(request);requestIds.push(request.id);
  if(ev.type==='API_RESPONSE'){
   var resource=STXContracts.createRecord('resource',{workspaceId:workspaceId,playlistId:playlist.id,requestId:request.id,resourceType:isPlaylist?'hls-playlist':'provider-api-response',classification:String(details.classification||'API_RESPONSE'),location:url,contentType:String(details.contentType||''),httpStatus:Number(details.status)||null,body:String(details.body||''),bodyLength:Number(details.bodyLength)||0,playlistFingerprint:String(details.playlistFingerprint||''),segmentCount:Number(details.segmentCount)||0,totalDurationSeconds:Number(details.totalDurationSeconds)||0,track:ev.track||'UNKNOWN',capturedAt:at,synthetic:false});records.push(resource);resourceIds.push(resource.id);
  }
  if(ev.type==='HTTP_ERROR'||ev.type==='LOAD_ERROR'){
   var finding=STXContracts.createRecord('finding',{workspaceId:workspaceId,playlistId:playlist.id,title:'Probe observed '+ev.type,category:'probe-http-error',severity:'warning',status:'observed',summary:'The probe browser observed a failed provider request.',observations:{url:url,status:Number(details.status)||Number(details.code)||null,reason:String(details.reason||details.description||'')},evidenceRefs:[request.id],synthetic:false,observedAt:at});records.push(finding);findingIds.push(finding.id);
  }
  events.push(STXContracts.createEvent('probe.capture-event',{probeEventType:ev.type||'UNKNOWN',requestId:request.id,url:url,status:Number(details.status)||null,classification:String(details.classification||''),trafficClass:traffic.trafficClass,track:ev.track||'UNKNOWN',synthetic:false},{workspaceId:workspaceId,playlistId:playlist.id,requestId:request.id,producer:{runtime:'browser',module:'yozora-response-probe',version:'1'}}));
 });
 if(records.length)await repo.saveRecords(records);
 for(var i=0;i<events.length;i++)await repo.appendEvent(events[i]);
 return {events:batch.events.length,records:records.length,playlistId:playlist.id,requestIds:requestIds,resourceIds:resourceIds,findingIds:findingIds};
}
async function poll(){
 if(importing)return;var secret=key(),workspaceId=sessionStorage.getItem('stxProbeWorkspace')||'';
 if(!secret||!workspaceId)return;
 importing=true;
 try{
  var inbox=await api('inbox','GET',null,secret),count=0,recordCount=0,analyzedCount=0,acked=[];
  var repo=window.stxRepository();
  for(var i=0;i<inbox.batches.length;i++){
   var batch=inbox.batches[i],result=await importBatch(repo,workspaceId,batch);
   count+=result.events;recordCount+=result.records;
   if(window.STXEvidenceIntelligence){
    result.batchId=batch.id;
    var report=await window.STXEvidenceIntelligence.process(repo,workspaceId,result.playlistId,result);
    if(typeof window.stxRenderEvidenceIntelligence==='function')window.stxRenderEvidenceIntelligence(report);
    analyzedCount+=report.requestCount;
    setStatus('Connected · imported '+result.events+' probe event(s), saved '+result.records+' evidence record(s), analyzed '+report.requestCount+' request(s).',true);
   }
   acked.push(batch.id);
  }
  if(acked.length)await api('ack','POST',{ids:acked},secret);
  if(count)setStatus('Connected · imported '+count+' probe event(s), stored '+recordCount+' evidence record(s), and analyzed '+analyzedCount+' request(s).',true);
 }catch(error){setStatus('Probe sync paused: '+(error.message||String(error)),false);}
 finally{importing=false;}
}
function startPolling(){if(pollTimer)clearInterval(pollTimer);pollTimer=setInterval(poll,2500);poll();}
function init(){
 var pair=$('stxProbePair'),copy=$('stxProbeCopy'),disconnect=$('stxProbeDisconnect'),keyDisplay=$('stxProbeKeyDisplay');
 if(!pair)return;
 function syncPairButton(){pair.disabled=pairing||paired;pair.textContent=pairing?'Preparing investigation…':paired?'Probe Connected':'Connect Android Probe';}
 pair.onclick=async function(){
  if(pairing||paired)return;
  pairing=true;syncPairButton();
  try{
   if(typeof window.stxEnsureWorkspaceForProbe!=='function')throw new Error('STX workspace setup is unavailable. Refresh STX Lab and retry.');
   var ready=await window.stxEnsureWorkspaceForProbe(),workspaceId=ready.workspaceId;
   if(!/^ws_[a-f0-9]{16,64}$/i.test(workspaceId))throw new Error('STX could not prepare a valid investigation workspace.');
   var secret=makeKey();await api('pair','POST',{workspaceId:workspaceId,key:secret});
   sessionStorage.setItem('stxProbeKey',secret);sessionStorage.setItem('stxProbeWorkspace',workspaceId);
   keyDisplay.value=secret;keyDisplay.hidden=false;copy.hidden=false;disconnect.hidden=false;keyDisplay.blur();
   paired=true;
   setStatus('Connected to '+(ready.created?'a new investigation':'the current investigation')+' · enter the pairing key in Yozora Response Probe APK. STX is listening. Disconnect before creating a new pairing.',true);startPolling();
  }catch(error){setStatus(error.message||String(error),false);}
  finally{pairing=false;syncPairButton();}
 };
 copy.onclick=function(){var v=keyDisplay.value;if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(v).then(function(){setStatus('Pairing key copied. Paste it into the APK.',true);});else{keyDisplay.select();document.execCommand('copy');setStatus('Pairing key copied.',true);}};
 disconnect.onclick=function(){if(pairing)return;if(pollTimer){clearInterval(pollTimer);pollTimer=null;}sessionStorage.removeItem('stxProbeKey');sessionStorage.removeItem('stxProbeWorkspace');keyDisplay.value='';keyDisplay.blur();keyDisplay.hidden=true;copy.hidden=true;disconnect.hidden=true;paired=false;syncPairButton();setStatus('Probe disconnected from this STX session.',false);};
 if(key()){paired=true;syncPairButton();keyDisplay.value=key();keyDisplay.hidden=false;copy.hidden=false;disconnect.hidden=false;keyDisplay.blur();setStatus('Paired · waiting for probe events.',true);startPolling();var savedWorkspace=sessionStorage.getItem('stxProbeWorkspace')||'';if(savedWorkspace&&window.STXEvidenceIntelligence&&typeof window.stxRepository==='function'){window.STXEvidenceIntelligence.latest(window.stxRepository(),savedWorkspace).then(function(report){if(report&&typeof window.stxRenderEvidenceIntelligence==='function')window.stxRenderEvidenceIntelligence(report);}).catch(function(error){setStatus('Saved investigation report could not be loaded: '+(error.message||String(error)),false);});}}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();