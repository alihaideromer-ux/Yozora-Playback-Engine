(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory(typeof globalThis!=='undefined'?globalThis:this,require('../src/stx-contracts'),require('./stx-site-graph'));
else root.STXEvidenceIntelligence=factory(root,root.STXContracts,root.STXSiteGraph);
})(typeof window!=='undefined'?window:globalThis,function(root,Contracts,SiteGraph){
'use strict';
if(!Contracts)throw new Error('STXContracts must load before evidence intelligence.');
function arr(v){return Array.isArray(v)?v:[];}
function unique(values){var seen={};return values.filter(function(v){if(!v||seen[v])return false;seen[v]=true;return true;});}
function hostOf(value){try{return new URL(value).hostname.toLowerCase().replace(/\.$/,'').replace(/^www\./,'');}catch(e){var host=String(value||'unknown').trim().toLowerCase().replace(/\.$/,'').replace(/^www\./,'');return host||'unknown';}}
function endpointClassification(url,context){var engine=root.STXProviderDiscovery;if(engine&&typeof engine.classifyEndpoint==='function')return engine.classifyEndpoint(url,context||{});return {category:'unknown',confidence:'low',reason:'Provider discovery module unavailable'};}
function classifyStatus(status){
 if(status===401)return {category:'authentication',label:'Authentication required or credentials rejected',severity:'warning'};
 if(status===403)return {category:'authorization',label:'Request forbidden by provider',severity:'warning'};
 if(status===429)return {category:'rate-limit',label:'Provider rate limit observed',severity:'warning'};
 if(status>=500)return {category:'upstream',label:'Provider or upstream server error',severity:'error'};
 if(status>=400)return {category:'http',label:'HTTP request failed',severity:'warning'};
 return null;
}
function classifyTraffic(data){
 data=data||{};var url=String(data.url||data.location||'').toLowerCase(),mime=String(data.contentType||'').toLowerCase(),kind=String(data.classification||data.resourceType||'').toUpperCase(),host='',path='';
 try{var parsed=new URL(url);host=parsed.hostname.toLowerCase();path=parsed.pathname.toLowerCase();}catch(ignore){path=url.split('?')[0];}
 var parts=path.split('/'),leaf=parts[parts.length-1]||'',ext=leaf.indexOf('.')>=0?leaf.split('.').pop():'';
 var adTokens=['/ads','/ad/','/advert','/vast','/vpaid','/preroll','/midroll','/postroll','/impression','/clicktrack','/tracking','/tracker','/pixel','/beacon','doubleclick','googlesyndication','adnxs','popunder'];
 var adHosts=['doubleclick','googlesyndication','adservice','adserver','adnxs','taboola','outbrain','criteo','exoclick','popads','propellerads','trafficjunky','hilltopads'];
 var playlist=kind.indexOf('HLS_MASTER')>=0||kind.indexOf('HLS_MEDIA')>=0||kind.indexOf('PLAYLIST')>=0;
 var media=['m3u8','mpd','m4s','ts','m4v','mp4','aac','m4a','vtt','srt','ass','key'].indexOf(ext)>=0;
 var api=url.indexOf('/api/stream/resolve')>=0||url.indexOf('/api/stream/m3u8')>=0||path.endsWith('/resolve');
 if(playlist||media||api||mime.indexOf('video/')===0||mime.indexOf('audio/')===0||mime.indexOf('text/vtt')===0)return {trafficClass:'playback',confidence:'high',reason:playlist?'captured HLS playlist response':media?'media or subtitle resource path':api?'known playback resolver endpoint':'media response content type',classifierVersion:1};
 if(adHosts.some(function(token){return host.indexOf(token)>=0;})||adTokens.some(function(token){return path.indexOf(token)>=0;}))return {trafficClass:'advertising',confidence:'medium',reason:'advertising or tracking endpoint pattern',classifierVersion:1};
 if(['css','js','mjs','png','jpg','jpeg','gif','webp','svg','ico','woff','woff2','ttf','otf'].indexOf(ext)>=0||mime.indexOf('text/css')===0||mime.indexOf('image/')===0||mime.indexOf('font/')===0||mime.indexOf('javascript')>=0)return {trafficClass:'page-infrastructure',confidence:'high',reason:'page asset extension or content type',classifierVersion:1};
 var event=String(data.eventType||'').toUpperCase();
 if(event.indexOf('DOCUMENT')===0||['PAGE_START','PAGE_FINISH','PROBE_READY','PROBE_LIMITED'].indexOf(event)>=0)return {trafficClass:'page-infrastructure',confidence:'high',reason:'document or page lifecycle event',classifierVersion:1};
 return {trafficClass:'unknown',confidence:'low',reason:'insufficient evidence to classify this request',classifierVersion:1};
}
function analyzePlaylist(resource){
 var body=String(resource.data.body||''),declared=Number(resource.data.bodyLength)||0;
 if(body.indexOf('#EXTM3U')!==0)return null;
 if(declared&&declared>body.length)return {status:'partial',reason:'Playlist response was truncated; structural counts are not treated as complete.'};
 if(!root.YozoraPlaylistInspector)return {status:'unavailable',reason:'Playlist parser is not loaded.'};
 try{
  var parsed=root.YozoraPlaylistInspector.parse(body,resource.data.location||'');
  return {status:'parsed',kind:parsed.kind,lineCount:parsed.lineCount,variantCount:parsed.variants.length,renditionCount:parsed.renditions.length,subtitleRenditionCount:parsed.renditions.filter(function(x){return String(x.type).toUpperCase()==='SUBTITLES';}).length,segmentCount:parsed.segments.length,keyMethods:unique(parsed.keys.map(function(x){return String(x.method||'').toUpperCase();})),mapCount:parsed.maps.length,endList:!!parsed.metadata.endList,targetDuration:parsed.metadata.targetDuration,mediaSequence:parsed.metadata.mediaSequence};
 }catch(error){return {status:'invalid',reason:String(error.message||error).slice(0,240)};}
}
function reportFromRecords(opened,analysis){
 opened=opened||{};var records=arr(opened.records).filter(Boolean),workspace=opened.workspace||{};
 if(!analysis||!analysis.id||!analysis.data)throw new TypeError('Evidence analysis record is incomplete.');
 var strategy=records.filter(function(r){return r.kind==='strategy'&&r.data&&r.data.analysisId===analysis.id;})[0]||null;
 var findings=arr(analysis.data.diagnoses).map(function(item){return records.filter(function(r){return r&&r.id===item.findingId;})[0];}).filter(Boolean);
 var obs=analysis.data.observations||{};
 var profilesById={};
 arr(analysis.data.providerProfiles).forEach(function(profile){
  var record=records.filter(function(r){return r&&r.kind==='provider'&&r.id===profile.providerId;})[0];
  if(record)profilesById[record.id]=Object.assign({},profile,{record:record});
 });
 // Provider cards represent the durable workspace inventory, not just the most recent capture batch.
 // A later episode may observe only one host; it must not make earlier saved provider profiles disappear.
 records.filter(function(record){
  return record&&record.kind==='provider'&&record.data&&record.data.workspaceId===workspace.id;
 }).forEach(function(record){
  if(profilesById[record.id])return;
  var data=record.data||{},observed=data.observed||{},endpoints=arr(observed.endpoints);
  profilesById[record.id]={
   providerId:record.id,
   host:String(data.name||data.providerKey||'Unknown provider'),
   endpointCount:endpoints.length,
   requestCount:Number(observed.requestCount)||0,
   confidence:String(data.confidence||'unknown'),
   record:record
  };
 });
 var profiles=Object.keys(profilesById).map(function(id){return profilesById[id];}).sort(function(a,b){return String(a.host||'').localeCompare(String(b.host||''));});
 return {workspaceId:workspace.id,analysis:analysis,strategy:strategy,findings:findings,profiles:profiles,siteGraph:obs.siteGraph||{version:1,nodes:[],relationships:[],counts:{},sourceHosts:[]},trafficCounts:obs.trafficCounts||{},episodeCount:Number(obs.episodeCount)||0,episodeKeys:arr(obs.episodeKeys),totalObservedRequestCount:Number(obs.totalObservedRequestCount)||Number(obs.requestCount)||0,requestCount:Number(obs.requestCount)||0,responseCount:Number(obs.responseCount)||0,playlistCount:Number(obs.playlistResponseCount)||0,parsedPlaylistCount:Number(obs.playlistParsedCount)||0,diagnosticCount:Number(obs.findingCount)||0,requestFlow:arr(obs.requestFlow),requestSequence:arr(obs.requestSequence),dependencyGraph:arr(obs.dependencyGraph),summary:arr(analysis.data.summaryLines),recommendations:arr(analysis.data.recommendations),confidence:analysis.data.confidence||'unknown'};
}
function latest(repository,workspaceId,playlistId){
 return repository.openWorkspace(workspaceId).then(function(opened){
  opened=opened||{};opened.records=arr(opened.records).filter(Boolean);opened.playlists=arr(opened.playlists).filter(Boolean);
  var reports=opened.records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-auto-evidence-intelligence'&&(!playlistId||r.data.playlistId===playlistId);}).sort(function(a,b){return String(b.createdAt).localeCompare(String(a.createdAt));});
  return reports.length?reportFromRecords(opened,reports[0]):null;
 });
}
function process(repository,workspaceId,playlistId,imported){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecords!=='function'||typeof repository.appendEvent!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 imported=imported||{};
 return repository.openWorkspace(workspaceId).then(function(opened){
  opened=opened||{};opened.records=arr(opened.records).filter(Boolean);opened.playlists=arr(opened.playlists).filter(Boolean);
  if(!opened.workspace||!opened.workspace.id)throw new TypeError('Evidence workspace record is missing or incomplete.');
  var prior=imported.batchId&&opened.records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-auto-evidence-intelligence'&&r.data.batchId===imported.batchId;})[0];
  if(prior)return reportFromRecords(opened,prior);
  var allRequests=opened.records.filter(function(r){return r.kind==='request'&&r.data&&r.data.playlistId===playlistId&&!!r.data.probeBatchId;});
  var classified=allRequests.map(function(r){return {record:r,classification:classifyTraffic(Object.assign({},r.data,{classification:r.data.classification||r.data.probeDetails&&r.data.probeDetails.classification}))};});
  var trafficCounts={'playback':0,'advertising':0,'page-infrastructure':0,'unknown':0};
  classified.forEach(function(item){trafficCounts[item.classification.trafficClass]++;});
  var requests=classified.filter(function(item){return item.classification.trafficClass==='playback';}).map(function(item){return item.record;});
  var siteGraph=SiteGraph&&typeof SiteGraph.build==='function'?SiteGraph.build(opened.records,{workspaceId:workspaceId,playlistId:playlistId,classifyTraffic:classifyTraffic,classifyEndpoint:endpointClassification}):{version:1,nodes:[],relationships:[],counts:{},sourceHosts:[]};
  function isProviderCandidate(record){
   var data=record.data||{},event=String(data.eventType||'').toUpperCase(),traffic=classifyTraffic(Object.assign({},data,{classification:data.classification||data.probeDetails&&data.probeDetails.classification})),endpoint=endpointClassification(data.url||'',{contentType:data.contentType||data.responseContentType||''});
   if(/^(PAGE_START|DOCUMENT_START|DOCUMENT|DOCUMENT_REQUEST|MAIN_FRAME_NAVIGATION|NAVIGATION)$/.test(event))return false;
   return traffic.trafficClass==='playback'||['resolver','authentication','playlist','subtitle','encryption-key','media-segment','configuration','api'].indexOf(endpoint.category)!==-1;
  }
  var requestIds=allRequests.map(function(r){return r.id;}),playbackRequestIds=requests.map(function(r){return r.id;}),episodeKeys=unique(requests.map(function(r){return String(r.data.episodeKey||'');}));
  var resources=opened.records.filter(function(r){return r.kind==='resource'&&r.data&&r.data.playlistId===playlistId&&playbackRequestIds.indexOf(r.data.requestId)!==-1;});
  var existingFindings=opened.records.filter(function(r){return r.kind==='finding'&&r.data&&r.data.playlistId===playlistId&&Array.isArray(r.data.evidenceRefs)&&r.data.evidenceRefs.some(function(id){return playbackRequestIds.indexOf(id)!==-1;});});
  var playlist=opened.playlists.filter(function(p){return p.id===playlistId;})[0];
  if(!playlist)throw new Error('Evidence intelligence could not find the selected playlist.');
  var hosts=unique(requests.map(function(r){return String(r.data.providerKey||'unknown');}));
  var advertisingHosts=unique(classified.filter(function(x){return x.classification.trafficClass==='advertising';}).map(function(x){return String(x.record.data.providerKey||'unknown');}));
  var statusCounts={},diagnoses=[],refs=allRequests.map(function(r){return r.id;}).concat(resources.map(function(r){return r.id;}),existingFindings.map(function(r){return r.id;}));
  requests.forEach(function(r){
   var status=Number(r.data.status)||0;
   if(status)statusCounts[status]=(statusCounts[status]||0)+1;
   var diagnosis=classifyStatus(status);
   if(diagnosis&&!existingFindings.some(function(f){return arr(f.data.evidenceRefs).indexOf(r.id)!==-1;})){
    diagnoses.push(Contracts.createRecord('finding',{workspaceId:workspaceId,playlistId:playlistId,title:diagnosis.label,category:'probe-'+diagnosis.category,severity:diagnosis.severity,status:'observed',summary:diagnosis.label+'. This is an observed HTTP status, not a confirmed root cause.',observations:{httpStatus:status,host:String(r.data.providerKey||'unknown'),method:String(r.data.method||'')},evidenceRefs:[r.id],synthetic:false,observedAt:new Date().toISOString()}));
   }
  });
  var playlistResources=resources.filter(function(r){return r.data.resourceType==='hls-playlist'||/^HLS_(MASTER|MEDIA)$/.test(String(r.data.classification||''));});
  var playlistAnalyses=playlistResources.map(function(r){return {resourceId:r.id,result:analyzePlaylist(r)};}).filter(function(x){return !!x.result;});
  var parsed=playlistAnalyses.filter(function(x){return x.result.status==='parsed';});
  var complete=playlistAnalyses.length>0&&parsed.length===playlistAnalyses.length;
  var methods=unique(parsed.reduce(function(all,x){return all.concat(x.result.keyMethods||[]);},[]));
  var ordered=requests.slice().sort(function(a,b){return String(a.data.observedAt||a.createdAt).localeCompare(String(b.data.observedAt||b.createdAt));});
  var flowByHost={};ordered.forEach(function(r){var host=String(r.data.providerKey||'unknown'),entry=flowByHost[host]||(flowByHost[host]={host:host,requestCount:0,methods:[],statuses:{},endpoints:[],firstSeen:r.data.observedAt||r.createdAt,lastSeen:r.data.observedAt||r.createdAt});entry.requestCount++;entry.methods.push(String(r.data.method||'UNKNOWN').toUpperCase());var status=Number(r.data.status)||0;if(status)entry.statuses[status]=(entry.statuses[status]||0)+1;var endpoint=String(r.data.url||'').split('?')[0];if(endpoint&&entry.endpoints.indexOf(endpoint)===-1)entry.endpoints.push(endpoint);entry.lastSeen=r.data.observedAt||r.createdAt;});
  var requestFlow=Object.keys(flowByHost).map(function(host){var e=flowByHost[host];e.methods=unique(e.methods);return e;});
   var profileCandidates=allRequests.filter(isProviderCandidate),profileRequests=imported.batchId?profileCandidates.filter(function(r){return r.data.probeBatchId===imported.batchId;}):profileCandidates;
   var profileFlowByHost={};profileRequests.forEach(function(r){var rawHost=String(r.data.providerKey||'unknown'),host=hostOf(rawHost),entry=profileFlowByHost[host]||(profileFlowByHost[host]={host:host,aliases:[],requestCount:0,methods:[],statuses:{},endpoints:[],firstSeen:r.data.observedAt||r.createdAt,lastSeen:r.data.observedAt||r.createdAt});if(entry.aliases.indexOf(rawHost)===-1)entry.aliases.push(rawHost);entry.requestCount++;entry.methods.push(String(r.data.method||'UNKNOWN').toUpperCase());var status=Number(r.data.status)||0;if(status)entry.statuses[status]=(entry.statuses[status]||0)+1;var endpoint=String(r.data.url||'').split('?')[0];if(endpoint&&entry.endpoints.indexOf(endpoint)===-1)entry.endpoints.push(endpoint);entry.lastSeen=r.data.observedAt||r.createdAt;});
   var profileFlow=Object.keys(profileFlowByHost).map(function(host){var e=profileFlowByHost[host];e.methods=unique(e.methods);return e;});
  var requestSequence=ordered.map(function(r){var c=classifyTraffic(Object.assign({},r.data,{classification:r.data.classification||r.data.probeDetails&&r.data.probeDetails.classification}));return {requestId:r.id,batchId:r.data.probeBatchId||null,episodeKey:String(r.data.episodeKey||'unknown'),host:String(r.data.providerKey||'unknown'),method:String(r.data.method||'UNKNOWN').toUpperCase(),eventType:String(r.data.eventType||''),status:Number(r.data.status)||null,endpoint:String(r.data.url||'').split('?')[0],trafficClass:c.trafficClass,classificationConfidence:c.confidence,classificationReason:c.reason,observedAt:r.data.observedAt||r.createdAt};});
  var dependencies=[],sequenceGroups={};
  requestSequence.forEach(function(item){var key=(item.batchId||'unbatched')+'::'+(item.episodeKey||'unknown');(sequenceGroups[key]||(sequenceGroups[key]=[])).push(item);});
  Object.keys(sequenceGroups).forEach(function(batchId){var sequence=sequenceGroups[batchId];for(var i=1;i<sequence.length;i++){var previous=sequence[i-1],current=sequence[i];dependencies.push({from:previous.endpoint,to:current.endpoint,kind:'observed-next',confidence:'low',batchId:batchId,evidenceRefs:[previous.requestId,current.requestId],note:'Chronological adjacency only; causation and dependency are not confirmed.'});}});
  playlistAnalyses.forEach(function(item){var resource=resources.filter(function(r){return r.id===item.resourceId;})[0],request=resource&&requests.filter(function(r){return r.id===resource.data.requestId;})[0];if(request&&item.result&&item.result.status==='parsed')dependencies.push({from:String(request.data.url||'').split('?')[0],to:'HLS '+item.result.kind+' playlist',kind:'response-contains-playlist',confidence:'high',evidenceRefs:[request.id,resource.id],note:'The captured response body was parsed as an HLS playlist.'});});
  var observations={requestCount:requests.length,totalObservedRequestCount:allRequests.length,episodeCount:episodeKeys.length,episodeKeys:episodeKeys,trafficCounts:trafficCounts,advertisingHosts:advertisingHosts,unknownTrafficCount:trafficCounts.unknown,responseCount:resources.length,providerHosts:hosts,statusCounts:statusCounts,requestFlow:requestFlow,requestSequence:requestSequence,dependencyGraph:dependencies,playlistResponseCount:playlistResources.length,playlistParsedCount:parsed.length,findingCount:existingFindings.length+diagnoses.length,playlistAnalyses:playlistAnalyses.map(function(x){return {resourceId:x.resourceId,result:x.result};}),encryptionMethods:methods,observedAt:new Date().toISOString()};
  var summary=[];
  summary.push(requests.length+' playback request(s) organized across '+hosts.length+' provider host(s)'+(episodeKeys.length?' and '+episodeKeys.length+' episode(s)':'')+'.');
  summary.push(trafficCounts.advertising+' advertising, '+trafficCounts['page-infrastructure']+' page-infrastructure, and '+trafficCounts.unknown+' unknown request(s) retained outside provider analysis.');
  summary.push(resources.length+' response resource(s) stored.');
  if(playlistResources.length)summary.push(parsed.length+' of '+playlistResources.length+' HLS playlist response(s) parsed.');
  if(diagnoses.length||existingFindings.length)summary.push((diagnoses.length+existingFindings.length)+' diagnostic finding(s) linked.');
  if(!playlistResources.length)summary.push('No HLS playlist response was present in this capture batch; playlist structure remains unknown.');
  var recommendations=[];
  if(!playlistResources.length)recommendations.push('Capture an episode load that includes the provider playlist response.');
  if(playlistAnalyses.some(function(x){return x.result.status==='partial';}))recommendations.push('Capture the complete playlist response; one or more responses were truncated.');
  if(statusCounts[401]||statusCounts[403])recommendations.push('Inspect authentication and authorization dependencies for the failed requests.');
  if(statusCounts[429])recommendations.push('Check request frequency and provider rate limits.');
  if(statusCounts[500]||statusCounts[502]||statusCounts[503]||statusCounts[504])recommendations.push('Compare the failed upstream requests with a fresh capture before attributing the failure to the adapter.');
  if(!recommendations.length)recommendations.push('Capture a second episode load and compare the request sequence to identify repeatable provider behavior.');
  var timestamp=new Date().toISOString();
  var analysis=Contracts.createRecord('analysis',{workspaceId:workspaceId,playlistId:playlistId,analysisType:'stx-auto-evidence-intelligence',status:'complete',synthetic:false,confidence:complete?'medium':'low',summary:summary.join(' '),summaryLines:summary,batchId:imported.batchId||null,observations:Object.assign({},observations,{siteGraph:siteGraph}),diagnoses:diagnoses.map(function(f){return {findingId:f.id,category:f.data.category,severity:f.data.severity};}),recommendations:recommendations,evidenceRefs:unique(refs),createdBy:'stx-evidence-intelligence-v1'},{createdAt:timestamp});
  var report=Contracts.createRecord('strategy',{workspaceId:workspaceId,playlistId:playlistId,title:'Automatic investigation plan',status:'active',synthetic:false,analysisId:analysis.id,steps:[
   {id:'organize',label:'Organize probe evidence',status:'complete'},
   {id:'parse',label:'Parse captured HLS playlists',status:playlistAnalyses.length?(complete?'complete':'partial'):'blocked'},
   {id:'diagnose',label:'Classify observed HTTP failures',status:diagnoses.length||existingFindings.length?'complete':'complete'},
   {id:'dependencies',label:'Determine authentication and request dependencies',status:'needs-evidence'},
   {id:'playback',label:'Verify playback, seeking and quality switching',status:'needs-live-test'},
   {id:'adapter',label:'Prepare reusable provider adapter',status:'needs-validation'}
  ],recommendations:recommendations,evidenceRefs:unique(refs).concat([analysis.id])},{createdAt:timestamp});
  var existingProviders=opened.records.filter(function(r){return r.kind==='provider'&&r.data&&r.data.workspaceId===workspaceId;}),providerProfiles=[],providerRecords=[];
  var discovery=root.STXProviderDiscovery,knownProviderHosts=existingProviders.map(function(r){return r.data.name||r.data.providerKey;}).concat(profileFlow.map(function(flow){return flow.host;})),hostFamilies=discovery&&typeof discovery.groupHosts==='function'?discovery.groupHosts(knownProviderHosts):[];
  function hostFamilyFor(host){return hostFamilies.filter(function(group){return group.hosts.indexOf(hostOf(host))!==-1;})[0]||{canonicalHost:hostOf(host),hosts:[hostOf(host)],confidence:'low',basis:'unresolved'};}
  profileFlow.forEach(function(flow){
   var providerKey=String(flow.host||'unknown').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64)||'unknown';
   var priorProvider=existingProviders.filter(function(r){return hostOf(r.data.providerKey)===flow.host||arr(r.data.hostAliases).some(function(alias){return hostOf(alias)===flow.host;});})[0],endpointMap={};
   profileRequests.filter(function(r){return hostOf(r.data.providerKey)===flow.host;}).forEach(function(r){
    var raw=String(r.data.url||''),path=raw.split('?')[0],entry=endpointMap[path]||(endpointMap[path]=(function(){var classification=endpointClassification(raw,{contentType:r.data.contentType||r.data.responseContentType||''});return {path:path,category:classification.category,classificationConfidence:classification.confidence,classificationReason:classification.reason,methods:[],count:0,statuses:{},queryKeys:[]};})());
    entry.count++;var method=String(r.data.method||'UNKNOWN').toUpperCase();if(entry.methods.indexOf(method)===-1)entry.methods.push(method);
    var status=Number(r.data.status)||0;if(status)entry.statuses[status]=(entry.statuses[status]||0)+1;
    try{new URL(raw).searchParams.forEach(function(v,k){if(entry.queryKeys.indexOf(k)===-1)entry.queryKeys.push(k);});}catch(ignore){}
   });
   var priorObserved=priorProvider&&priorProvider.data.observed||{},priorEndpoints=arr(priorObserved.endpoints);
   priorEndpoints.forEach(function(old){var entry=endpointMap[old.path]||(endpointMap[old.path]=(function(){var classification=endpointClassification(old.path,{});return {path:old.path,category:old.category||classification.category,classificationConfidence:old.classificationConfidence||classification.confidence,classificationReason:old.classificationReason||classification.reason,methods:[],count:0,statuses:{},queryKeys:[]};})());entry.category=entry.category||old.category||'unknown';entry.count+=Number(old.count)||0;(old.methods||[]).forEach(function(v){if(entry.methods.indexOf(v)===-1)entry.methods.push(v);});Object.keys(old.statuses||{}).forEach(function(k){entry.statuses[k]=(entry.statuses[k]||0)+old.statuses[k];});(old.queryKeys||[]).forEach(function(k){if(entry.queryKeys.indexOf(k)===-1)entry.queryKeys.push(k);});});
   var endpoints=Object.keys(endpointMap).map(function(path){return endpointMap[path];});
   var authSignals=[];if(flow.statuses[401])authSignals.push('HTTP 401 observed');if(flow.statuses[403])authSignals.push('HTTP 403 observed');
   if(!authSignals.length)authSignals=arr(priorObserved.authSignals).filter(function(v){return v!=='No authentication failure observed in this capture';});
   if(!authSignals.length)authSignals.push('No authentication failure observed in this capture');
   var hostPlaylist=playlistAnalyses.filter(function(item){var resource=resources.filter(function(r){return r.id===item.resourceId;})[0];return resource&&hostOf(resource.data.location)===flow.host&&(!imported.batchId||resource.data.requestId&&profileRequests.some(function(r){return r.id===resource.data.requestId;}));});
   var variantCount=hostPlaylist.reduce(function(n,item){return n+(item.result&&item.result.variantCount||0);},0),hasEncryption=hostPlaylist.some(function(item){return item.result&&item.result.keyMethods&&item.result.keyMethods.length;});
   var playlistMode=hasEncryption?'encrypted':variantCount?'multi-variant':String(priorProvider&&priorProvider.data.classification&&priorProvider.data.classification.playlist||'unknown');
   var combinedStatuses=Object.assign({},priorObserved.statuses||{});Object.keys(flow.statuses||{}).forEach(function(k){combinedStatuses[k]=(combinedStatuses[k]||0)+flow.statuses[k];});
   var combinedMethods=unique(arr(priorObserved.methods).concat(flow.methods));
   var aliases=unique(arr(priorProvider&&priorProvider.data.hostAliases).concat(flow.aliases||[],[flow.host])),hostFamily=hostFamilyFor(flow.host),graphNode=siteGraph.nodes.filter(function(item){return item.host===flow.host;})[0]||{roles:['streaming-provider'],roleConfidence:{'streaming-provider':'low'},roleReasons:{'streaming-provider':['Provider endpoint pattern observed']}};var profileData={workspaceId:workspaceId,providerKey:providerKey,name:flow.host,roles:graphNode.roles.slice(),roleConfidence:graphNode.roleConfidence,roleReasons:graphNode.roleReasons,hostAliases:aliases,hostFamily:{canonicalHost:hostFamily.canonicalHost,hosts:hostFamily.hosts,confidence:hostFamily.confidence,basis:hostFamily.basis},identityStatus:hostFamily.hosts.length>1?'related-host':'canonical-host',classification:{authMode:'unknown',validity:'unknown',authorization:'unknown',delivery:'unknown',playlist:playlistMode},confidence:hostPlaylist.length?'medium':String(priorProvider&&priorProvider.data.confidence||'low'),evidenceRefs:[{recordId:analysis.id,kind:'analysis'}].concat(arr(priorProvider&&priorProvider.data.evidenceRefs).filter(function(ref){return ref.recordId!==analysis.id;})),sourceIds:priorProvider&&Array.isArray(priorProvider.data.sourceIds)?priorProvider.data.sourceIds.slice():[],observed:{requestCount:(Number(priorObserved.requestCount)||0)+flow.requestCount,methods:combinedMethods,statuses:combinedStatuses,endpoints:endpoints,authSignals:authSignals,playlistResponses:(Number(priorObserved.playlistResponses)||0)+hostPlaylist.length,variantCount:Math.max(Number(priorObserved.variantCount)||0,variantCount),encryptionMethods:unique(arr(priorObserved.encryptionMethods).concat(methods)),lastSeen:flow.lastSeen},profileVersion:1};
   providerProfiles.push({providerId:priorProvider?priorProvider.id:null,host:flow.host,endpointCount:endpoints.length,requestCount:profileData.observed.requestCount,confidence:profileData.confidence});
   var provider=Contracts.createRecord('provider',profileData,{id:priorProvider?priorProvider.id:undefined,createdAt:priorProvider?priorProvider.createdAt:timestamp,updatedAt:timestamp});
   providerRecords.push(provider);providerProfiles[providerProfiles.length-1].providerId=provider.id;
  });
  var nextWorkspace=Object.assign({},opened.workspace,{revision:opened.workspace.revision+1,updatedAt:timestamp,data:Object.assign({},opened.workspace.data)});
  var providerIds=(nextWorkspace.data.providerIds||[]).slice();providerRecords.forEach(function(p){if(providerIds.indexOf(p.id)===-1)providerIds.push(p.id);});nextWorkspace.data.providerIds=providerIds;
  analysis.data.providerProfiles=providerProfiles;
  var records=[nextWorkspace,analysis,report].concat(diagnoses,providerRecords);
  return repository.saveRecords(records).then(function(saved){
   var event=Contracts.createEvent('evidence.intelligence.completed',{analysisId:analysis.id,strategyId:report.id,requestCount:requests.length,responseCount:resources.length,playlistParsedCount:parsed.length,diagnosticCount:diagnoses.length,recommendations:recommendations},{workspaceId:workspaceId,playlistId:playlistId,producer:{runtime:'lab',module:'stx-evidence-intelligence',version:'1'}});
   return repository.appendEvent(event).then(function(){
    var savedAnalysis=saved.filter(function(r){return r.kind==='analysis'&&r.id===analysis.id;})[0];
    return reportFromRecords({workspace:opened.workspace,playlists:opened.playlists,records:opened.records.concat(saved)},savedAnalysis);
   });
  });
 });
}
return {process:process,latest:latest,classifyStatus:classifyStatus,classifyTraffic:classifyTraffic};
});
