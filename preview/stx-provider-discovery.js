(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.STXProviderDiscovery=factory();
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
var RULES=[
 {category:'resolver',patterns:[/\/resolve(?:\/|$)/i,/\/sources?\/[^/]+\/(?:stream|playback)/i,/\/get[-_]?stream/i,/\/watch\//i]},
 {category:'authentication',patterns:[/\/auth(?:entication|orization)?(?:\/|$)/i,/\/token(?:\/|$)/i,/\/session(?:\/|$)/i,/\/login(?:\/|$)/i]},
 {category:'playlist',patterns:[/\.m3u8?$/i,/\.mpd$/i,/\/playlist(?:\/|$)/i,/\/manifest(?:\/|$)/i]},
 {category:'subtitle',patterns:[/\.(?:vtt|srt|ass|ssa)$/i,/\/subtitles?(?:\/|$)/i,/\/captions?(?:\/|$)/i]},
 {category:'encryption-key',patterns:[/\.key$/i,/\/keys?(?:\/|$)/i]},
 {category:'media-segment',patterns:[/\.(?:ts|m4s|mp4|m4v|aac|m4a|cmfv|cmfa)$/i,/\/segment(?:s)?(?:\/|$)/i]},
 {category:'configuration',patterns:[/\/config(?:uration)?(?:\/|$)/i,/\/settings(?:\/|$)/i]},
 {category:'api',patterns:[/\/api(?:\/|$)/i,/\/graphql(?:\/|$)/i]}
];
function cleanHost(value){
 var raw=String(value||'').trim().toLowerCase();
 if(!raw)return '';
 try{if(raw.indexOf('://')<0)raw='https://'+raw;var u=new URL(raw);return u.hostname.toLowerCase().replace(/^www\./,'').replace(/\.$/,'');}
 catch(ignore){return raw.replace(/^www\./,'').split('/')[0].split(':')[0].replace(/\.$/,'');}
}
function classifyEndpoint(url,context){
 context=context||{};var raw=String(url||''),path='',host='',mime=String(context.contentType||'').toLowerCase();
 try{var parsed=new URL(raw,context.baseUrl||'https://invalid.local');host=parsed.hostname.toLowerCase();path=parsed.pathname.toLowerCase();}
 catch(ignore){path=raw.split('?')[0].toLowerCase();}
 var result=null;
 for(var i=0;i<RULES.length&&!result;i++){
  if(RULES[i].patterns.some(function(pattern){return pattern.test(path);}))result=RULES[i].category;
 }
 if(!result&&(/mpegurl|dash\+xml/.test(mime)))result='playlist';
 if(!result&&/text\/vtt|subrip|subtitle/.test(mime))result='subtitle';
 if(!result&&/^video\//.test(mime)||!result&&/^audio\//.test(mime))result='media-segment';
 if(!result&&/^application\/(?:json|xml)/.test(mime))result='api';
 if(!result&&/^image\//.test(mime))result='page-asset';
 var confidence=result?(mime||/\.(?:m3u8?|mpd|vtt|srt|ts|m4s|mp4|key)$/i.test(path)||/\/(?:resolve|token|auth|playlist|manifest|subtitles?|segments?)(?:\/|$)/i.test(path)?'high':'medium'):'low';
 return {category:result||'unknown',confidence:confidence,host:host||cleanHost(context.host),path:path||raw.split('?')[0],reason:result?'URL path or response type matched an endpoint pattern':'No endpoint-specific signal was found',classifierVersion:1};
}
function groupHosts(values){
 var hosts=[],seen={};
 (Array.isArray(values)?values:[]).forEach(function(value){
  var host=cleanHost(value);if(host&&!seen[host]){seen[host]=true;hosts.push(host);}
 });
 hosts.sort();
 var groups=[];
 hosts.forEach(function(host){
  var parent=groups.filter(function(group){return host===group.canonicalHost||host.slice(-(group.canonicalHost.length+1))==='.'+group.canonicalHost||group.canonicalHost.slice(-(host.length+1))==='.'+host;})[0];
  if(parent){parent.hosts.push(host);if(host.split('.').length<parent.canonicalHost.split('.').length)parent.canonicalHost=host;}
  else groups.push({canonicalHost:host,hosts:[host],confidence:'medium',basis:'same-host-or-subdomain'});
 });
 return groups.map(function(group){group.hosts.sort();if(group.hosts.length===1){group.confidence='high';group.basis='exact-host';}return group;});
}
return {classifyEndpoint:classifyEndpoint,normalizeHost:cleanHost,groupHosts:groupHosts};
});
