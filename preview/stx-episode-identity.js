(function(root,factory){
'use strict';
var api=factory();
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.STXEpisodeIdentity=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
function parseCandidate(value){
 if(typeof value!=='string'||!value.trim())return null;
 try{
  var url=new URL(value,'https://anixo.buzz'),path=url.pathname||'';
  var match=path.match(/^\/e\/(\d+)\/(\d+)\/(sub|dub)\/?$/i);
  if(!match)return null;
  var host=url.hostname.toLowerCase();
  return {key:host+':'+match[1]+':'+match[2],path:'/e/'+match[1]+'/'+match[2],seriesId:match[1],episodeNumber:match[2],track:match[3].toUpperCase(),host:host};
 }catch(error){return null;}
}
function fromEvent(event){
 event=event||{};
 var details=event.details||{},headers=details.headers||{};
 var candidates=[event.url,details.pageUrl,details.episodePath,details.referer,headers.referer,headers.Referer];
 for(var i=0;i<candidates.length;i++){var parsed=parseCandidate(candidates[i]);if(parsed)return parsed;}
 var type=String(event.type||'').toUpperCase();
 if(['PAGE_START','PLAYER_NAVIGATION','EPISODE_LOAD'].indexOf(type)!==-1){
  var navigationCandidates=[event.url,details.pageUrl,details.episodePath];
  for(var j=0;j<navigationCandidates.length;j++){
   try{var nav=new URL(navigationCandidates[j],'https://anixo.buzz');if(nav.hostname.toLowerCase()==='anixo.buzz')return {clear:true,key:null,path:null,host:'anixo.buzz'};}catch(ignore){}
  }
 }
 return null;
}
function dedupeKey(episodeKey,fingerprint){
 return String(episodeKey||'unknown')+'::'+String(fingerprint||'');
}
return {fromEvent:fromEvent,dedupeKey:dedupeKey,parseCandidate:parseCandidate};
});