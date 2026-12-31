(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.STXSiteGraph=factory();
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function hostOf(value){
 try{return new URL(String(value||'')).hostname.toLowerCase().replace(/^www\./,'').replace(/\.$/,'');}
 catch(ignore){return String(value||'').trim().toLowerCase().replace(/^www\./,'').replace(/\.$/,'');}
}
function urlHost(value){try{return hostOf(new URL(String(value||'')).hostname);}catch(ignore){return '';}}
function firstHost(details,keys){
 for(var i=0;i<keys.length;i++){var host=urlHost(details&&details[keys[i]]);if(host)return host;}
 return '';
}
function build(records,options){
 options=options||{};records=arr(records);
 var classifyTraffic=options.classifyTraffic||function(){return {trafficClass:'unknown',confidence:'low',reason:'classifier unavailable'};};
 var classifyEndpoint=options.classifyEndpoint||function(){return {category:'unknown',confidence:'low',reason:'classifier unavailable'};};
 var requests=records.filter(function(r){return r&&r.kind==='request'&&r.data&&r.data.workspaceId===options.workspaceId&&(!options.playlistId||r.data.playlistId===options.playlistId)&&r.data.probeBatchId&&r.data.synthetic!==true;});
 var nodes={},edges={},sourceHosts={};
 requests.forEach(function(record){var d=record.data||{},host=hostOf(d.providerKey||d.url),event=String(d.eventType||'').toUpperCase();if(host&&/^(PAGE_START|DOCUMENT_START|DOCUMENT|DOCUMENT_REQUEST|MAIN_FRAME_NAVIGATION|NAVIGATION)$/.test(event))sourceHosts[host]=true;});
 function node(host){if(!host)return null;return nodes[host]||(nodes[host]={host:host,roles:[],roleConfidence:{},roleReasons:{},requestCount:0,endpointCategories:[],evidenceRefs:[],firstSeen:null,lastSeen:null});}
 function addRole(n,role,confidence,reason,ref){
  if(!n)return;
  if(n.roles.indexOf(role)===-1)n.roles.push(role);
  var rank={low:1,medium:2,high:3};
  if(!n.roleConfidence[role]||(rank[confidence]||0)>(rank[n.roleConfidence[role]]||0))n.roleConfidence[role]=confidence||'low';
  if(!n.roleReasons[role])n.roleReasons[role]=[];
  if(reason&&n.roleReasons[role].indexOf(reason)===-1)n.roleReasons[role].push(reason);
  if(ref&&n.evidenceRefs.indexOf(ref)===-1)n.evidenceRefs.push(ref);
 }
 function edge(from,to,kind,confidence,basis,ref){
  if(!from||!to||from===to)return;
  var key=[from,to,kind].join('|'),e=edges[key]||(edges[key]={from:from,to:to,kind:kind,confidence:confidence,basis:basis,evidenceRefs:[]});
  if(ref&&e.evidenceRefs.indexOf(ref)===-1)e.evidenceRefs.push(ref);
  if(confidence==='high')e.confidence='high';
 }
 requests.forEach(function(record){
  var d=record.data||{},host=hostOf(d.providerKey||d.url),url=String(d.url||''),details=d.probeDetails||d.details||{},event=String(d.eventType||'').toUpperCase(),pageEvent=/^(PAGE_START|DOCUMENT_START|DOCUMENT|DOCUMENT_REQUEST|MAIN_FRAME_NAVIGATION|NAVIGATION)$/.test(event);
  if(!host||host==='unknown'||!/^https?:\/\//i.test(url))return;
  var n=node(host),traffic=classifyTraffic(Object.assign({},d,{classification:d.classification||details.classification})),endpoint=classifyEndpoint(url,{contentType:d.contentType||d.responseContentType||details.contentType||''});
  n.requestCount++;
  var stamp=d.observedAt||record.createdAt||null;
  if(stamp&&(!n.firstSeen||stamp<n.firstSeen))n.firstSeen=stamp;
  if(stamp&&(!n.lastSeen||stamp>n.lastSeen))n.lastSeen=stamp;
  if(endpoint.category&&n.endpointCategories.indexOf(endpoint.category)===-1)n.endpointCategories.push(endpoint.category);
  if(record.id&&n.evidenceRefs.indexOf(record.id)===-1)n.evidenceRefs.push(record.id);
  if(traffic.trafficClass==='playback'||['playlist','media-segment','subtitle','encryption-key'].indexOf(endpoint.category)!==-1)
   addRole(n,'streaming-provider','high',traffic.reason||endpoint.reason,record.id);
  if(!pageEvent&&['resolver','authentication','api','configuration'].indexOf(endpoint.category)!==-1)
   addRole(n,'provider-api',endpoint.confidence||'medium',endpoint.reason,record.id);
  if(traffic.trafficClass==='advertising'||(traffic.trafficClass==='page-infrastructure'&&!pageEvent))
   addRole(n,'supporting-service',traffic.confidence||'medium',traffic.reason,record.id);
  if(pageEvent){
   addRole(n,'source-website','high','Observed top-level page/document navigation event',record.id);sourceHosts[host]=true;
  }
  var path='';try{path=new URL(url).pathname.toLowerCase();}catch(ignore){}
  var playerRuntimeHost=['jwpcdn.com','jwplayer.com','videojs.com','plyr.io','clappr.io','flowplayer.com','artplayer.org'].some(function(token){return host.indexOf(token)!==-1;});
  var playerRuntimePath=/\\/player(?:\\/|$)/i.test(path)&&(/\\.(?:js|mjs)(?:$|\\?)/i.test(url)||/javascript/i.test(String(d.contentType||details.contentType||'')));
  if(playerRuntimeHost||playerRuntimePath)addRole(n,'player-runtime','medium',playerRuntimeHost?'Known player-runtime CDN host observed':'Player runtime asset path observed',record.id);
  var explicitPlayer=firstHost(details,['playerUrl','embedUrl','iframeUrl','frameUrl']);
  if(explicitPlayer){
   var playerNode=node(explicitPlayer);
   addRole(playerNode,'player','high','Explicit player/frame URL in captured request metadata',record.id);
   var source=firstHost(details,['pageUrl','documentUrl','topLevelUrl','referrer','Referer']);
   if(source){addRole(node(source),'source-website','medium','Page/document context attached to player frame evidence',record.id);sourceHosts[source]=true;edge(source,explicitPlayer,'embeds-player','high','Explicit page and frame URLs captured together',record.id);}
  }
  var referrerHost=firstHost(details,['Referer','referer']);
  if(referrerHost&&referrerHost!==host){
   var referrerNode=node(referrerHost);
   if(sourceHosts[referrerHost])addRole(referrerNode,'source-website','medium','HTTP Referer header matches an observed top-level source website',record.id);
   else addRole(referrerNode,'page-context','medium','HTTP Referer header identifies a referring page host',record.id);
   edge(referrerHost,host,'page-context-request','medium','HTTP Referer header identifies the referring page/document',record.id);
  }
  var initiator=firstHost(details,['initiatorUrl','documentUrl','pageUrl','frameUrl','iframeUrl','playerUrl','embedUrl']);
  if(initiator&&initiator!==host&&(traffic.trafficClass==='playback'||['playlist','media-segment','subtitle','encryption-key','resolver','api'].indexOf(endpoint.category)!==-1)){
   edge(initiator,host,'initiated-provider-request','medium','Request metadata identifies a different initiator/document/frame host',record.id);
  }
  if(/(?:^|\/)(?:embed|player|watch)(?:\/|$)/i.test((function(){try{return new URL(url).pathname;}catch(ignore){return url;}})())&&/FRAME|IFRAME|DOCUMENT|NAVIGATION/.test(event)){
   addRole(n,'player','medium','Player-like path observed on a frame or document event',record.id);
  }
 });
 var nodeList=Object.keys(nodes).map(function(host){var n=nodes[host];n.roles.sort();n.endpointCategories.sort();Object.keys(n.roleReasons).forEach(function(role){n.roleReasons[role]=n.roleReasons[role].slice(0,8);});return n;}).sort(function(a,b){return a.host.localeCompare(b.host);});
 var edgeList=Object.keys(edges).map(function(key){return edges[key];}).sort(function(a,b){return a.from.localeCompare(b.from)||a.to.localeCompare(b.to);});
 var counts={sourceWebsites:0,players:0,playerRuntimeHosts:0,streamingProviders:0,providerApis:0,supportingServices:0,unclassified:0};
 nodeList.forEach(function(n){if(n.roles.indexOf('source-website')!==-1)counts.sourceWebsites++;if(n.roles.indexOf('player')!==-1)counts.players++;if(n.roles.indexOf('player-runtime')!==-1)counts.playerRuntimeHosts++;if(n.roles.indexOf('streaming-provider')!==-1)counts.streamingProviders++;if(n.roles.indexOf('provider-api')!==-1)counts.providerApis++;if(n.roles.indexOf('supporting-service')!==-1)counts.supportingServices++;if(!n.roles.length)counts.unclassified++;});
 return {version:1,nodes:nodeList,relationships:edgeList,counts:counts,sourceHosts:Object.keys(sourceHosts),method:'Roles require observed URL, event, endpoint, response-type, or explicit frame/initiator evidence. Relationships are emitted only when request metadata connects the hosts. Host co-occurrence alone is not treated as a dependency.'};
}
return {build:build,hostOf:hostOf};
});
