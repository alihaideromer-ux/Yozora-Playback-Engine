(function(){
'use strict';
var API=((window.STXConnectivity&&window.STXConnectivity.API_ROOT)||'/api/stx-probe')+'/';
var pollTimer=null,idlePollCount=-1,importing=false,pairing=false,pairingReady=false,deviceAuthenticated=false,sessionMemory={};
function sessionGet(name){try{var store=window.sessionStorage;if(store)return store.getItem(name)||'';}catch(error){}return sessionMemory[name]||'';}
function sessionSet(name,value){try{var store=window.sessionStorage;if(store){store.setItem(name,String(value));delete sessionMemory[name];return true;}}catch(error){}sessionMemory[name]=String(value);return false;}
function sessionRemove(name){try{var store=window.sessionStorage;if(store)store.removeItem(name);}catch(error){}delete sessionMemory[name];}
function utf8Bytes(value){var text=String(value||'');if(typeof TextEncoder==='function')return new TextEncoder().encode(text);var encoded=unescape(encodeURIComponent(text)),bytes=new Uint8Array(encoded.length);for(var i=0;i<encoded.length;i++)bytes[i]=encoded.charCodeAt(i);return bytes;}
function fallbackDigest(bytes){var hashes=[2166136261,2246822519,3266489917,668265263];for(var i=0;i<bytes.length;i++){for(var j=0;j<hashes.length;j++){hashes[j]^=(bytes[i]+j*37)&255;hashes[j]=Math.imul(hashes[j],16777619+j*2)>>>0;}}return hashes.map(function(value){return ('00000000'+value.toString(16)).slice(-8);}).join('');}
function $(id){return document.getElementById(id);}
function setStatus(message,state){var el=$('stxProbeStatus');if(el){el.textContent=message;el.dataset.state=typeof state==='string'?state:(state?'good':'bad');}}
function disconnectButtonState(isPairingReady){return{hidden:!isPairingReady,textContent:'Clear pairing key'};}
function pairingReadbackMatches(data,workspaceId){return !!data&&data.workspaceId===workspaceId&&Array.isArray(data.batches);}
function syncPairButton(){var pair=$('stxProbePair'),disconnect=$('stxProbeDisconnect');if(pair){pair.disabled=pairing||pairingReady;pair.textContent=pairing?'Preparing investigation…':deviceAuthenticated?'Probe Authenticated':pairingReady?'Waiting for APK…':'Connect Android Probe';}if(disconnect){var state=disconnectButtonState(pairingReady);disconnect.hidden=state.hidden;disconnect.textContent=state.textContent;}}
function key(){return sessionGet('stxProbeKey');}
function makeKey(){var bytes=new Uint8Array(32);if(!window.crypto||typeof window.crypto.getRandomValues!=='function')throw new Error('This browser does not provide secure random-number generation required for pairing.');window.crypto.getRandomValues(bytes);return btoa(String.fromCharCode.apply(null,bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
async function parseApiResponse(response,path,method){
 var raw=await response.text(),contentType=response.headers&&response.headers.get?response.headers.get('content-type')||'unknown':'unknown',data;
 try{data=raw?JSON.parse(raw):{};}
 catch(error){
  throw new Error('STX Probe API returned a non-JSON response (HTTP '+response.status+', '+contentType+') for '+String(method||'GET').toUpperCase()+' '+API+path+'. Check the Pages Function response for this endpoint.');
 }
 if(!response.ok)throw new Error(data&&data.error?data.error:('STX Probe API request failed (HTTP '+response.status+') for '+String(method||'GET').toUpperCase()+' '+API+path+'.'));
 return data;
}
async function api(path,method,body,secret){
 var headers={'content-type':'application/json'};if(secret)headers['X-STX-Probe-Key']=secret;
 var response=await fetch(API+path,{method:method||'GET',headers:headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});
 return parseApiResponse(response,path,method);
}
function safeUrl(raw){try{var u=new URL(raw);return u.origin+u.pathname+(u.search?'?'+Array.from(u.searchParams.keys()).join('&'):'');}catch(e){return String(raw||'').slice(0,1000);}}
async function sha256Text(value){
 var bytes=utf8Bytes(value),cryptoApi=window.crypto;
 if(cryptoApi&&cryptoApi.subtle&&typeof cryptoApi.subtle.digest==='function'){
  try{var hash=await cryptoApi.subtle.digest('SHA-256',bytes);return Array.prototype.map.call(new Uint8Array(hash),function(byte){return byte.toString(16).padStart(2,'0');}).join('');}catch(error){}
 }
 return fallbackDigest(bytes);
}
async function eventFingerprint(ev,episodeKey){
 var details=ev.details||{},body=ev.type==='API_RESPONSE'?String(details.body||''):'';
 var bodyDigest=body?await sha256Text(body):'';
 var eventType=String(ev.type||'PROBE_EVENT').toUpperCase(),isEpisodeNavigation=['PAGE_START','PLAYER_NAVIGATION','EPISODE_LOAD'].indexOf(eventType)!==-1;
 var normalized={
  method:String(ev.method||'').toUpperCase(),
  eventType:eventType,
  url:isEpisodeNavigation&&episodeKey&&episodeKey!=='unknown'?'episode:'+episodeKey:safeUrl(ev.url||''),
  status:Number(details.status)||Number(details.code)||null,
  contentType:String(details.contentType||'').toLowerCase(),
  classification:String(details.classification||'').toUpperCase(),
  bodyDigest:bodyDigest,
  playlistFingerprint:String(details.playlistFingerprint||''),
  segmentCount:Number(details.segmentCount)||0,
  totalDurationSeconds:Number(details.totalDurationSeconds)||0
 };
 return sha256Text(JSON.stringify(normalized));
}
async function legacyFingerprint(request,resource){
 var d=request.data||{},details=d.probeDetails||{},body=resource&&resource.data?String(resource.data.body||''):'';
 var oldEventType=String(d.eventType||'PROBE_EVENT').toUpperCase(),isEpisodeNavigation=['PAGE_START','PLAYER_NAVIGATION','EPISODE_LOAD'].indexOf(oldEventType)!==-1;
 var normalized={
  method:String(d.method||'').toUpperCase(),
  eventType:oldEventType,
  url:isEpisodeNavigation&&d.episodeKey?'episode:'+d.episodeKey:String(d.url||''),
  status:Number(d.status)||null,
  contentType:String(d.contentType||'').toLowerCase(),
  classification:String(details.classification||resource&&resource.data&&resource.data.classification||'').toUpperCase(),
  bodyDigest:body?await sha256Text(body):'',
  playlistFingerprint:String(resource&&resource.data&&resource.data.playlistFingerprint||''),
  segmentCount:Number(resource&&resource.data&&resource.data.segmentCount)||0,
  totalDurationSeconds:Number(resource&&resource.data&&resource.data.totalDurationSeconds)||0
 };
 return sha256Text(JSON.stringify(normalized));
}
async function importBatch(repo,workspaceId,batch){
 if(!batch||!batch.id)throw new Error('Probe inbox returned a batch without an ID; it was left unacknowledged for retry.');
 if(!Array.isArray(batch.events))throw new Error('Probe batch '+batch.id+' has no valid events array; it was left unacknowledged for retry.');
 var opened=await repo.openWorkspace(workspaceId);
 if(!opened||!opened.workspace||!opened.workspace.id)throw new Error('Probe workspace could not be reopened; the batch was left unacknowledged.');
 var workspaceRecords=Array.isArray(opened.records)?opened.records.filter(Boolean):[],playlists=Array.isArray(opened.playlists)?opened.playlists.filter(Boolean):[];
 var priorRequests=workspaceRecords.filter(function(r){return r&&r.kind==='request'&&r.data&&r.data.probeBatchId===batch.id;}),selectedId=typeof window.stxCurrentPlaylistId==='function'?window.stxCurrentPlaylistId():null,primaryPlaylistId=opened.workspace.data&&opened.workspace.data.primaryPlaylistId,playlist=playlists.filter(function(p){return p&&p.id===selectedId;})[0]||playlists.filter(function(p){return p&&p.id===primaryPlaylistId;})[0]||playlists.filter(function(p){return !!(p&&p.id);})[0];
 if(!playlist||!playlist.id)throw new Error('Selected STX workspace has no valid playlist. Probe batch '+batch.id+' was left unacknowledged.');
 if(!window.STXEpisodeIdentity)throw new Error('STX episode identity module is not loaded. Refresh STX Lab and retry.');
 var sameEpisodePlaylist=String(opened.workspace.data.probeActiveEpisodePlaylistId||'')===playlist.id;
 var initialEpisodeKey=sameEpisodePlaylist?String(opened.workspace.data.probeActiveEpisodeKey||''):'',activeEpisodeKey=initialEpisodeKey,activeEpisodePath=sameEpisodePlaylist?String(opened.workspace.data.probeActiveEpisodePath||''):'';
 if(priorRequests.length){var priorIds=priorRequests.map(function(r){return r.id;}),priorResources=opened.records.filter(function(r){return r.kind==='resource'&&priorIds.indexOf(r.data.requestId)!==-1;}),priorFindings=opened.records.filter(function(r){return r.kind==='finding'&&Array.isArray(r.data.evidenceRefs)&&r.data.evidenceRefs.some(function(id){return priorIds.indexOf(id)!==-1;});});return {events:batch.events.length,records:priorRequests.length+priorResources.length+priorFindings.length,playlistId:playlist.id,requestIds:priorIds,resourceIds:priorResources.map(function(r){return r.id;}),findingIds:priorFindings.map(function(r){return r.id;}),duplicateEvents:0,newEvents:priorRequests.length};}
 var existing=workspaceRecords.filter(function(r){return r&&r.kind==='request'&&r.data&&r.data.playlistId===playlist.id;}),resourceByRequest={};
 workspaceRecords.filter(function(r){return r&&r.kind==='resource'&&r.data;}).forEach(function(r){resourceByRequest[r.data.requestId]=r;});
 var known={};
 for(var k=0;k<existing.length;k++){
  var old=existing[k];if(!old.data.episodeKey||old.data.episodeKey==='unknown')continue;
  var fp=old.data.evidenceFingerprint&&old.data.evidenceFingerprintVersion===2?old.data.evidenceFingerprint:await legacyFingerprint(old,resourceByRequest[old.id]);
  known[window.STXEpisodeIdentity.dedupeKey(old.data.episodeKey,fp)]=true;
 }
 var newRecords=[],events=[],requestIds=[],resourceIds=[],findingIds=[],duplicateEvents=0,batchCorrelationId='probe-'+String(batch.id),previousEventId=null;
 for(var index=0;index<batch.events.length;index++){
  var ev=batch.events[index],details=ev.details||{},context=window.STXEpisodeIdentity.fromEvent(ev);
  if(context&&context.clear){activeEpisodeKey='';activeEpisodePath='';}
  else if(context){activeEpisodeKey=context.key;activeEpisodePath=context.path;}
  var episodeKey=activeEpisodeKey||'unknown',dedupeEpisodeKey=episodeKey==='unknown'?'unknown-batch:'+String(batch.id):episodeKey,url=safeUrl(ev.url||''),fingerprint=await eventFingerprint(ev,episodeKey),scopedFingerprint=window.STXEpisodeIdentity.dedupeKey(dedupeEpisodeKey,fingerprint);
  if(known[scopedFingerprint]){duplicateEvents++;continue;}
  known[scopedFingerprint]=true;
  var at=new Date().toISOString(),isPlaylist=ev.type==='API_RESPONSE'&&/^HLS_(MASTER|MEDIA)$/.test(details.classification||''),traffic=window.STXEvidenceIntelligence&&window.STXEvidenceIntelligence.classifyTraffic?window.STXEvidenceIntelligence.classifyTraffic({url:ev.url||'',eventType:ev.type||'',contentType:details.contentType||'',classification:details.classification||''}):{trafficClass:'unknown',confidence:'low',reason:'classifier unavailable',classifierVersion:0};
  var request=STXContracts.createRecord('request',{workspaceId:workspaceId,playlistId:playlist.id,providerKey:(function(){try{return new URL(ev.url).hostname;}catch(e){return 'unknown';}})(),eventType:ev.type||'PROBE_EVENT',method:ev.method||'',url:url,status:Number(details.status)||Number(details.code)||null,contentType:String(details.contentType||''),trafficClass:traffic.trafficClass,trafficConfidence:traffic.confidence,trafficReason:traffic.reason,trafficClassifierVersion:traffic.classifierVersion,track:ev.track||'UNKNOWN',trackConfidence:ev.trackConfidence||'NONE',episodeKey:episodeKey==='unknown'?null:episodeKey,episodePath:activeEpisodePath||null,probeBatchId:batch.id,correlationId:batchCorrelationId,evidenceFingerprint:fingerprint,evidenceFingerprintVersion:2,observedAt:at,probeDetails:Object.assign({},details,{body:undefined}),synthetic:false});
  newRecords.push(request);requestIds.push(request.id);
  if(ev.type==='API_RESPONSE'){
   var resource=STXContracts.createRecord('resource',{workspaceId:workspaceId,playlistId:playlist.id,requestId:request.id,episodeKey:episodeKey==='unknown'?null:episodeKey,episodePath:activeEpisodePath||null,correlationId:batchCorrelationId,evidenceFingerprint:fingerprint,resourceType:isPlaylist?'hls-playlist':'provider-api-response',classification:String(details.classification||'API_RESPONSE'),location:url,contentType:String(details.contentType||''),httpStatus:Number(details.status)||null,body:String(details.body||''),bodyLength:Number(details.bodyLength)||0,playlistFingerprint:String(details.playlistFingerprint||''),segmentCount:Number(details.segmentCount)||0,totalDurationSeconds:Number(details.totalDurationSeconds)||0,track:ev.track||'UNKNOWN',capturedAt:at,synthetic:false});newRecords.push(resource);resourceIds.push(resource.id);
  }
  if(ev.type==='HTTP_ERROR'||ev.type==='LOAD_ERROR'){
   var finding=STXContracts.createRecord('finding',{workspaceId:workspaceId,playlistId:playlist.id,title:'Probe observed '+ev.type,category:'probe-http-error',severity:'warning',status:'observed',summary:'The probe browser observed a failed provider request.',observations:{url:url,status:Number(details.status)||Number(details.code)||null,reason:String(details.reason||details.description||'')},evidenceRefs:[request.id],synthetic:false,observedAt:at});newRecords.push(finding);findingIds.push(finding.id);
  }
  events.push(STXContracts.createEvent('probe.capture-event',{probeEventType:ev.type||'UNKNOWN',requestId:request.id,episodeKey:episodeKey==='unknown'?null:episodeKey,url:url,status:Number(details.status)||Number(details.code)||null,classification:String(details.classification||''),trafficClass:traffic.trafficClass,track:ev.track||'UNKNOWN',synthetic:false},{workspaceId:workspaceId,playlistId:playlist.id,requestId:request.id,correlationId:batchCorrelationId,causationId:previousEventId||undefined,producer:{runtime:'browser',module:'yozora-response-probe',version:'1'}}));
  previousEventId=events[events.length-1].eventId;request.data.lastEventId=previousEventId;
 }
 if(activeEpisodeKey!==initialEpisodeKey||activeEpisodePath!==String(opened.workspace.data.probeActiveEpisodePath||'')){
  var nextWorkspace=Object.assign({},opened.workspace,{data:Object.assign({},opened.workspace.data,{probeActiveEpisodePlaylistId:playlist.id,probeActiveEpisodeKey:activeEpisodeKey||null,probeActiveEpisodePath:activeEpisodePath||null})});
  newRecords.unshift(nextWorkspace);
 }
 if(typeof repo.saveBatch!=='function')throw new Error('STX workspace repository does not support atomic probe-batch persistence. Update the Lab repository module and retry.');
 await repo.saveBatch(newRecords,events);
 return {events:batch.events.length,records:newRecords.length,playlistId:playlist.id,requestIds:requestIds,resourceIds:resourceIds,findingIds:findingIds,duplicateEvents:duplicateEvents,newEvents:requestIds.length};
}
async function analyzeImportedBatch(repo,workspaceId,result,batch){
 var outcome={report:null,error:null,renderError:null,analyzedCount:0};
 if(!window.STXEvidenceIntelligence)return outcome;
 try{
  if(result.newEvents>0){
   result.batchId=batch.id;
   outcome.report=await window.STXEvidenceIntelligence.process(repo,workspaceId,result.playlistId,result);
  }else{
   outcome.report=await window.STXEvidenceIntelligence.latest(repo,workspaceId,result.playlistId);
  }
  outcome.analyzedCount=Number(outcome.report&&outcome.report.requestCount)||0;
  if(outcome.report&&typeof window.stxRenderEvidenceIntelligence==='function'){
   try{window.stxRenderEvidenceIntelligence(outcome.report);}
   catch(renderError){outcome.renderError=renderError;}
  }
 }catch(error){outcome.error=error;}
 return outcome;
}
function nextPollDelay(hasBatches,idlePolls){if(hasBatches)return 1000;var step=Math.max(0,Math.min(Number(idlePolls)||0,3));return Math.min(2500*Math.pow(2,step),15000);}
if(typeof window!=='undefined')window.STXProbeConnector={importBatch:importBatch,analyzeImportedBatch:analyzeImportedBatch,eventFingerprint:eventFingerprint,parseApiResponse:parseApiResponse,nextPollDelay:nextPollDelay,disconnectButtonState:disconnectButtonState,pairingReadbackMatches:pairingReadbackMatches,sessionGet:sessionGet,sessionSet:sessionSet,sessionRemove:sessionRemove,sha256Text:sha256Text};
async function poll(){
 if(importing||document.hidden)return;var secret=key(),workspaceId=sessionGet('stxProbeWorkspace')||'';
 if(!secret||!workspaceId)return;
 importing=true;var hasBatches=false;
 try{
  if(!window.STXProbeConnectivityAdapter||typeof window.STXProbeConnectivityAdapter.createReceiver!=='function')throw new Error('STX connectivity adapter is unavailable. Refresh STX Lab and retry.');
  var client=window.STXProbeConnectivityAdapter.createReceiver({key:secret,workspaceId:workspaceId,clientId:'stx-lab-browser'});
  var status=await client.connect();
  if(status.deviceAuthenticatedAt)deviceAuthenticated=true;
  syncPairButton();
  var repo=window.stxRepository(),count=0,recordCount=0,analyzedCount=0,duplicateCount=0,analysisErrors=0,renderErrors=0,latestReport=null;
  var receiveResult=await client.receive(async function(batch){
   hasBatches=true;
   var result;
   try{result=await importBatch(repo,workspaceId,batch);}
   catch(importError){
    var importTrace=String(importError&&importError.stack||'').split('\\n').slice(0,4).join(' ← ');
    throw new Error('Probe sync paused for batch '+String(batch.id).slice(0,18)+' · stage: import · '+(importError.message||String(importError))+(importTrace?' · '+importTrace:'')+' · retrying without acknowledging or discarding evidence.');
   }
   count+=result.events;recordCount+=result.records;duplicateCount+=Number(result.duplicateEvents)||0;
   var analysis=await analyzeImportedBatch(repo,workspaceId,result,batch);
   if(analysis.report)latestReport=analysis.report;
   analyzedCount+=analysis.analyzedCount;
   if(analysis.error){analysisErrors++;log('Probe evidence was durably imported; evidence intelligence analysis failed.',analysis.error.message||String(analysis.error));}
   if(analysis.renderError){renderErrors++;log('Probe evidence and analysis were saved; evidence-intelligence rendering failed.',analysis.renderError.message||String(analysis.renderError));}
  });
  if(receiveResult.failed&&receiveResult.failed.length){var failed=receiveResult.failed[0],acknowledgedCount=receiveResult.acknowledged.length,pendingCount=Number(receiveResult.pending)||receiveResult.failed.length;setStatus('PARTIAL SYNC · '+acknowledgedCount+' batch(es) imported and acknowledged · '+pendingCount+' batch(es) remain pending in order · blocked at '+String(failed.batchId||'unknown').slice(0,18)+' · '+(failed.message||failed.code||'import failed')+'. Earlier evidence is saved; later batches will wait until this batch succeeds.','pending');}
  else if(count){var graphCounts=latestReport&&latestReport.siteGraph&&latestReport.siteGraph.counts||{};setStatus('Capture received · '+count+' incoming event(s), '+duplicateCount+' duplicate(s) skipped, '+recordCount+' new evidence record(s) stored; '+analyzedCount+' playback request(s) analyzed; '+((latestReport&&latestReport.profiles)||[]).length+' provider profile(s), '+(graphCounts.sourceWebsites||0)+' source site(s), '+(graphCounts.players||0)+' player host(s), '+(graphCounts.playerRuntimeHosts||0)+' player-runtime host(s), and '+(graphCounts.streamingProviders||0)+' streaming host(s) identified.'+(analysisErrors?' Evidence intelligence failed for '+analysisErrors+' batch(es); captured evidence is saved and remains available.':'')+(renderErrors?' '+renderErrors+' evidence view(s) could not render.':''),true);}
  else if(deviceAuthenticated)setStatus('Probe authenticated · awaiting first capture.',true);
  else setStatus('Pairing key ready · waiting for APK authentication. Paste the key into the APK and tap CONNECT STX.','pending');
 }catch(error){setStatus('Probe sync paused: '+(error.message||String(error)),false);}
 finally{importing=false;if(key()&&sessionGet('stxProbeWorkspace')&&!document.hidden){if(hasBatches)idlePollCount=-1;else idlePollCount=Math.min(idlePollCount+1,3);schedulePoll(nextPollDelay(hasBatches,idlePollCount));}}
}
function clearPollTimer(){if(pollTimer!==null){clearTimeout(pollTimer);pollTimer=null;}}
function schedulePoll(delay){clearPollTimer();pollTimer=setTimeout(function(){pollTimer=null;poll();},delay);}
function startPolling(){clearPollTimer();idlePollCount=-1;if(!document.hidden)poll();}
function init(){
 var pair=$('stxProbePair'),copy=$('stxProbeCopy'),disconnect=$('stxProbeDisconnect'),keyDisplay=$('stxProbeKeyDisplay');
 if(!pair)return;
  pair.onclick=async function(){
  if(pairing||pairingReady)return;
  pairing=true;syncPairButton();
  try{
   if(typeof window.stxEnsureWorkspaceForProbe!=='function')throw new Error('STX workspace setup is unavailable. Refresh STX Lab and retry.');
   var ready=await window.stxEnsureWorkspaceForProbe(),workspaceId=ready.workspaceId;
   if(!/^ws_[a-f0-9]{16,64}$/i.test(workspaceId))throw new Error('STX could not prepare a valid investigation workspace.');
   var secret=makeKey();await api('pair','POST',{workspaceId:workspaceId,key:secret});
   sessionSet('stxProbeKey',secret);sessionSet('stxProbeWorkspace',workspaceId);
   keyDisplay.value=secret;keyDisplay.hidden=false;copy.hidden=false;keyDisplay.blur();
   pairingReady=true;deviceAuthenticated=false;syncPairButton();
   setStatus('Pairing key ready · paste it into Yozora Response Probe APK and tap CONNECT STX. Waiting for device authentication.','pending');startPolling();
  }catch(error){setStatus(error.message||String(error),false);}
  finally{pairing=false;syncPairButton();}
 };
 copy.onclick=function(){var v=keyDisplay.value;if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(v).then(function(){setStatus('Pairing key copied · paste it into the APK and tap CONNECT STX.','pending');});else{keyDisplay.select();document.execCommand('copy');setStatus('Pairing key copied · paste it into the APK and tap CONNECT STX.','pending');}};
 disconnect.onclick=function(){if(pairing)return;clearPollTimer();idlePollCount=-1;sessionRemove('stxProbeKey');sessionRemove('stxProbeWorkspace');keyDisplay.value='';keyDisplay.blur();keyDisplay.hidden=true;copy.hidden=true;pairingReady=false;deviceAuthenticated=false;syncPairButton();setStatus('Pairing key cleared from this Lab session. The server-side pairing remains valid until it expires or is replaced.', 'pending');};
 if(key()){pairingReady=true;deviceAuthenticated=false;syncPairButton();keyDisplay.value=key();keyDisplay.hidden=false;copy.hidden=false;keyDisplay.blur();setStatus('Pairing key restored · waiting for APK authentication.','pending');startPolling();var savedWorkspace=sessionGet('stxProbeWorkspace')||'';if(savedWorkspace&&window.STXEvidenceIntelligence&&typeof window.stxRepository==='function'){window.STXEvidenceIntelligence.latest(window.stxRepository(),savedWorkspace).then(function(report){if(report&&typeof window.stxRenderEvidenceIntelligence==='function')window.stxRenderEvidenceIntelligence(report);}).catch(function(error){setStatus('Saved investigation report could not be loaded: '+(error.message||String(error)),false);});}}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
document.addEventListener('visibilitychange',function(){if(document.hidden){clearPollTimer();}else if(key()){startPolling();}});
if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('online',function(){if(key())startPolling();});
})();