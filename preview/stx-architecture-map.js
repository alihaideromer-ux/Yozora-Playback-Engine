(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory(require('./playlist-inspector'));
else root.STXArchitectureMap=factory(root.YozoraPlaylistInspector);
})(typeof window!=='undefined'?window:this,function(Inspector){
'use strict';
function arr(v){return Array.isArray(v)?v:[];}
function hostOf(value){try{return new URL(value).hostname.toLowerCase().replace(/^www\\./,'').replace(/\\.$/,'');}catch(e){return String(value||'').toLowerCase();}}
function endpoint(value){try{var u=new URL(value);return u.origin+u.pathname;}catch(e){return String(value||'').split('?')[0];}}
function safeLabel(value){try{var u=new URL(value);return u.hostname+u.pathname;}catch(e){return String(value||'').slice(0,180);}}
function build(records,provider){
 records=arr(records);if(!provider)return {nodes:[],edges:[],summary:{requests:0,playlists:0,declaredResources:0,matchedRequests:0}};
 var data=provider.data||{},aliases=arr(data.hostAliases).concat([data.name,data.providerKey]).filter(Boolean).map(hostOf),requests=records.filter(function(r){return r.kind==='request'&&r.data&&aliases.indexOf(hostOf(r.data.providerKey||r.data.url))!==-1;});
 var requestByEndpoint={},nodes=[],edges=[],seen={};
 function addNode(id,type,label,detail){if(seen[id])return;seen[id]=true;nodes.push({id:id,type:type,label:label,detail:detail||''});}
 function addEdge(from,to,kind,confidence,refs,note){edges.push({from:from,to:to,kind:kind,confidence:confidence,evidenceRefs:arr(refs),note:note||''});}
 requests.forEach(function(r){var u=endpoint(r.data.url||'');(requestByEndpoint[u]||(requestByEndpoint[u]=[])).push(r);var category=String(r.data.classification||r.data.resourceType||'').toUpperCase();var resolver=/RESOLV|API/.test(category)||u.indexOf('/resolve')>=0||u.indexOf('/embed')>=0||u.indexOf('/source')>=0;var type=Number(r.data.status)===401||Number(r.data.status)===403?'authentication':resolver?'resolver':'request';addNode('request:'+r.id,type,safeLabel(r.data.url),String(r.data.method||'GET').toUpperCase()+' · HTTP '+(r.data.status||'unknown'))});
 var resources=records.filter(function(r){return r.kind==='resource'&&r.data&&requests.some(function(q){return q.id===r.data.requestId;})&&(/hls-playlist/i.test(String(r.data.resourceType||''))||/^HLS_(MASTER|MEDIA)$/.test(String(r.data.classification||''))||String(r.data.body||'').indexOf('#EXTM3U')===0);});
 var declared=0,matched=0,playlistCount=0;
 resources.forEach(function(resource){
  var request=requests.filter(function(r){return r.id===resource.data.requestId;})[0],base=resource.data.location||request&&request.data.url||'';
  if(!request||!Inspector||!String(resource.data.body||'').startsWith('#EXTM3U'))return;
  var parsed;try{parsed=Inspector.parse(resource.data.body,base);}catch(e){return;}
  playlistCount++;var pid='playlist:'+resource.id;addNode(pid,'playlist',safeLabel(base),parsed.kind.toUpperCase()+' playlist · '+parsed.lineCount+' lines');
  addEdge('request:'+request.id,pid,'response-contains-playlist','high',[request.id,resource.id],'Captured response body parsed as an HLS playlist.');
  var refs=[];
  parsed.variants.forEach(function(x){refs.push({url:x.uri,type:'variant',detail:(x.resolution||'variant')+' · '+(x.bandwidth||0)+' bps'});});
  parsed.renditions.forEach(function(x){if(x.uri)refs.push({url:x.uri,type:String(x.type||'rendition').toLowerCase(),detail:[x.name,x.language].filter(Boolean).join(' · ')});});
  parsed.keys.forEach(function(x){if(x.uri)refs.push({url:x.uri,type:'key',detail:'Encryption key · '+(x.method||'method unknown')});});
  parsed.maps.forEach(function(x){if(x.uri)refs.push({url:x.uri,type:'init-map',detail:'Initialization map'});});
  parsed.segments.forEach(function(x){if(x.uri)refs.push({url:x.uri,type:'segment',detail:'Segment '+x.sequence+' · '+x.duration+'s'});});
  refs.slice(0,300).forEach(function(ref,i){
   declared++;var target=endpoint(ref.url),id='declared:'+pid+':'+i,found=requestByEndpoint[target]||[];
   var type=ref.type==='variant'?'playlist':ref.type.indexOf('subtitle')===0?'subtitle':ref.type==='key'?'encryption-key':ref.type==='init-map'?'init-map':'media-segment';
   addNode(id,type,safeLabel(ref.url),ref.detail+(found.length?' · observed '+found.length+' matching request(s)':' · declared in playlist'));
   addEdge(pid,id,'playlist-declares-'+ref.type,'high',[request.id,resource.id],'URI is explicitly present in the captured playlist body.');
   found.forEach(function(match){matched++;addEdge('request:'+match.id,id,'captured-request-matches','high',[match.id,resource.id],'Captured request matches the playlist-declared host and path.');});
  });
 });
 var auth=requests.filter(function(r){return Number(r.data.status)===401||Number(r.data.status)===403;});
 auth.forEach(function(r){addNode('auth:'+r.id,'authentication',safeLabel(r.data.url),'HTTP '+r.data.status+' observed · '+String(r.data.method||'GET').toUpperCase());});
 return {nodes:nodes,edges:edges,summary:{requests:requests.length,playlists:playlistCount,declaredResources:declared,matchedRequests:matched,authenticationFailures:auth.length},scope:'provider',evidenceBased:true};
}
return {build:build};
});
