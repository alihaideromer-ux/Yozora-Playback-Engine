(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory(require('../src/stx-contracts'),require('./stx-provider-discovery'),require('./playlist-inspector'));
else root.STXProviderLearning=factory(root.STXContracts,root.STXProviderDiscovery,root.YozoraPlaylistInspector);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts,Discovery,Inspector){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function unique(v){var seen={};return v.filter(function(x){if(x===null||x===undefined||x===''||seen[String(x)])return false;seen[String(x)]=true;return true;});}
function host(value){try{return new URL(String(value||'').indexOf('://')<0?'https://'+value:value).hostname.toLowerCase().replace(/^www\\./,'');}catch(e){return String(value||'').toLowerCase().replace(/^www\\./,'').split('/')[0];}}
function cleanUrl(value){try{var u=new URL(value);return u.origin+u.pathname;}catch(e){return String(value||'').split('?')[0];}}
function pathPattern(value){
 var path='';try{path=new URL(value).pathname;}catch(e){path=String(value||'').split('?')[0];}
 return path.split('/').map(function(part){
  if(!part)return '';
  if(/^[a-f0-9]{12,}$/i.test(part)||/^[0-9]{4,}$/.test(part)||/^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(part))return '{id}';
  return part;
 }).join('/');
}
function providerMatches(record,provider){
 var d=record&&record.data||{},p=provider&&provider.data||{},key=String(p.providerKey||'').toLowerCase();
 if(d.providerId===provider.id)return true;
 if(key&&String(d.providerKey||'').toLowerCase()===key)return true;
 var aliases=arr(p.hostAliases).concat([p.name,p.providerKey]).filter(Boolean).map(host);
 var candidate=host(d.url||d.providerKey||'');
 return !!candidate&&aliases.indexOf(candidate)!==-1;
}
function derive(records,provider,previous){
 records=arr(records);if(!provider||provider.kind!=='provider')throw new TypeError('A provider record is required.');
 var requests=records.filter(function(r){return r.kind==='request'&&r.data&&providerMatches(r,provider);});
 var requestById={};requests.forEach(function(r){requestById[r.id]=r;});
 var resources=records.filter(function(r){return r.kind==='resource'&&r.data&&requestById[r.data.requestId];});
 var groups={},episodes={},batches={},statusCounts={},methods={},playlistGroups={},evidence=[];
 requests.forEach(function(r){
  var d=r.data||{},url=cleanUrl(d.url),h=host(url),classification=Discovery?Discovery.classifyEndpoint(url,{contentType:d.contentType||d.responseContentType}):{category:'unknown',confidence:'low'};
  var category=classification.category||'unknown',method=String(d.method||'GET').toUpperCase(),pattern=pathPattern(url),key=[h,method,category,pattern].join('|');
  var item=groups[key]||(groups[key]={key:key,host:h,method:method,category:category,pathPattern:pattern,occurrences:0,statuses:{},captureKeys:[],episodeKeys:[],evidenceRefs:[],firstSeen:null,lastSeen:null,confidence:classification.confidence||'low'});
  item.occurrences++;var status=Number(d.status)||0;if(status)item.statuses[status]=(item.statuses[status]||0)+1;
  var capture=String(d.probeBatchId||d.captureId||''),episode=String(d.episodeKey||'');
  if(capture)item.captureKeys.push(capture);else if(episode)item.captureKeys.push('episode:'+episode);else item.captureKeys.push('request:'+r.id);
  if(episode)item.episodeKeys.push(episode);
  item.evidenceRefs.push(r.id);evidence.push(r.id);
  var seen=String(d.observedAt||r.createdAt||'');if(seen&&(!item.firstSeen||seen<item.firstSeen))item.firstSeen=seen;if(seen&&(!item.lastSeen||seen>item.lastSeen))item.lastSeen=seen;
  if(capture)batches[capture]=true;if(episode)episodes[episode]=true;
 });
 var patterns=Object.keys(groups).map(function(k){
  var g=groups[k];g.captureCount=unique(g.captureKeys).length;g.episodeCount=unique(g.episodeKeys).length;g.evidenceRefs=unique(g.evidenceRefs);g.repeatability=g.captureCount>1?'cross-capture':g.occurrences>1?'recurring':'single-observation';delete g.captureKeys;delete g.episodeKeys;return g;
 }).sort(function(a,b){return b.occurrences-a.occurrences||a.key.localeCompare(b.key);});
 resources.forEach(function(resource){
  var d=resource.data||{},body=String(d.body||'');if(!/^#EXTM3U/.test(body)||!Inspector)return;
  var request=requestById[d.requestId],base=d.location||request&&request.data.url;if(!base)return;
  try{
   var parsed=Inspector.parse(body,base),kind=String(parsed.kind||'unknown'),variantCount=arr(parsed.variants).length,keyMethods=unique(arr(parsed.keys).map(function(k){return String(k.method||'unknown').toUpperCase();})),renditions=unique(arr(parsed.renditions).map(function(x){return String(x.type||'unknown').toLowerCase();}));
   var key=[kind,variantCount>1?'multi-variant':variantCount===1?'single-variant':'no-variant',keyMethods.join(',')||'unencrypted',renditions.sort().join(',')].join('|');
   var item=playlistGroups[key]||(playlistGroups[key]={key:key,playlistKind:kind,variantCount:variantCount,variantMode:variantCount>1?'multi-variant':variantCount===1?'single-variant':'no-variant',encryptionMethods:keyMethods,renditionTypes:renditions,observations:0,evidenceRefs:[],episodeKeys:[],captureKeys:[]});
   item.observations++;item.evidenceRefs.push(resource.id,request.id);
   var ep=String(request.data.episodeKey||''),batch=String(request.data.probeBatchId||request.data.captureId||'');
   if(ep)item.episodeKeys.push(ep);if(batch)item.captureKeys.push(batch);
  }catch(ignore){}
 });
 var playlistPatterns=Object.keys(playlistGroups).map(function(k){var x=playlistGroups[k];x.evidenceRefs=unique(x.evidenceRefs);x.episodeCount=unique(x.episodeKeys).length;x.captureCount=unique(x.captureKeys).length;delete x.episodeKeys;delete x.captureKeys;return x;});
 var statusTotal=0;requests.forEach(function(r){var s=Number(r.data.status)||0;if(s)statusCounts[s]=(statusCounts[s]||0)+1;var m=String(r.data.method||'GET').toUpperCase();methods[m]=(methods[m]||0)+1;});
 var prior=previous&&previous.data||{},priorPatterns=arr(prior.patterns),priorKeys=priorPatterns.map(function(x){return x.key;}),currentKeys=patterns.map(function(x){return x.key;}),newPatterns=currentKeys.filter(function(k){return priorKeys.indexOf(k)===-1;}),removedPatterns=priorKeys.filter(function(k){return currentKeys.indexOf(k)===-1;});
 var statusChanges=[],newPlaylistPatterns=playlistPatterns.map(function(x){return x.key;}).filter(function(k){return arr(prior.playlistPatterns).map(function(p){return p.key;}).indexOf(k)===-1;});
 patterns.forEach(function(pattern){var old=priorPatterns.filter(function(p){return p.key===pattern.key;})[0],oldStatuses=old&&old.statuses||{},newStatuses=Object.keys(pattern.statuses||{}).filter(function(status){return !oldStatuses[status];});if(old&&newStatuses.length)statusChanges.push({key:pattern.key,statuses:newStatuses});});
 var changed=!!previous&&(newPatterns.length>0||removedPatterns.length>0||statusChanges.length>0||newPlaylistPatterns.length>0||JSON.stringify(arr(prior.playlistPatterns))!==JSON.stringify(playlistPatterns));
 var payload={workspaceId:provider.data.workspaceId,providerId:provider.id,providerKey:provider.data.providerKey,analysisType:'stx-provider-learning-v1',learningVersion:1,requestCount:requests.length,resourceCount:resources.length,captureCount:Object.keys(batches).length,episodeCount:Object.keys(episodes).length,methods:methods,statusCounts:statusCounts,patterns:patterns,playlistPatterns:playlistPatterns,evidenceRefs:unique(evidence.concat(resources.map(function(r){return r.id;}))),changeSummary:{newPatterns:newPatterns,removedPatterns:removedPatterns,statusChanges:statusChanges,newPlaylistPatterns:newPlaylistPatterns,changed:changed},updatedAt:new Date().toISOString()};
 payload.fingerprint=JSON.stringify({patterns:patterns.map(function(x){return [x.key,x.occurrences,x.captureCount,x.episodeCount,x.statuses];}),playlistPatterns:playlistPatterns.map(function(x){return [x.key,x.observations,x.captureCount,x.episodeCount];})});
 return payload;
}
function build(repository,workspaceId,providerId){
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecord!=='function')return Promise.reject(new TypeError('A compatible STX repository is required.'));
 return repository.openWorkspace(workspaceId).then(function(opened){
  var records=arr(opened.records),provider=records.filter(function(r){return r.kind==='provider'&&r.id===providerId;})[0];
  if(!provider)throw new Error('Provider profile not found in workspace.');
  var prior=records.filter(function(r){return r.kind==='analysis'&&r.data&&r.data.analysisType==='stx-provider-learning-v1'&&r.data.providerId===providerId;}).sort(function(a,b){return String(b.createdAt).localeCompare(String(a.createdAt));})[0]||null;
  var data=derive(records,provider,prior),same=prior&&prior.data.fingerprint===data.fingerprint;
  if(same)return {status:'unchanged',provider:provider,learning:prior,data:prior.data};
  var saved=Contracts.createRecord('analysis',data,{id:prior&&prior.id,createdAt:prior&&prior.createdAt});
  return repository.saveRecord(saved).then(function(result){
   var eventPromise=typeof repository.appendEvent==='function'?repository.appendEvent(Contracts.createEvent('provider.learning-updated',{learningId:result.id,requestCount:data.requestCount,patternCount:data.patterns.length,newPatternCount:data.changeSummary.newPatterns.length,changed:data.changeSummary.changed,fingerprint:data.fingerprint},{workspaceId:workspaceId,providerId:providerId,producer:{runtime:'lab',module:'stx-provider-learning',version:'1'}})):Promise.resolve(null);
   return eventPromise.then(function(){return {status:prior?'updated':'built',provider:provider,learning:result,data:result.data};});
  });
 });
}
return {derive:derive,build:build,pathPattern:pathPattern};
});
