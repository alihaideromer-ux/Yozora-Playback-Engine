(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.YozoraProxyCompatibility=factory();
})(typeof window!=='undefined'?window:this,function(){
'use strict';
function normalizeBase(base){
 if(typeof base!=='string'||!base.trim())throw new Error('Worker base URL is required.');
 var parsed;try{parsed=new URL(base.trim());}catch(e){throw new Error('Worker base URL is invalid.');}
 if(parsed.protocol!=='https:'&&parsed.protocol!=='http:')throw new Error('Worker must use HTTP(S).');
 if(parsed.username||parsed.password)throw new Error('Worker URL cannot contain embedded credentials.');
 return parsed.href.replace(/\/$/,'');
}
function buildProxyUrl(base,sourceUrl,referer){
 var source;try{source=new URL(sourceUrl);}catch(e){throw new Error('Source URL is invalid.');}
 if(source.protocol!=='https:'&&source.protocol!=='http:')throw new Error('Only HTTP(S) source URLs are supported.');
 if(source.username||source.password)throw new Error('Source URL cannot contain embedded credentials.');
 var target=normalizeBase(base)+'/proxy/stream?url='+encodeURIComponent(source.href);
 if(referer&&String(referer).trim()){
  var ref;try{ref=new URL(String(referer).trim());}catch(e){throw new Error('Referer URL is invalid.');}
  if(ref.protocol!=='https:'&&ref.protocol!=='http:')throw new Error('Referer must use HTTP(S).');
  target+='&referer='+encodeURIComponent(ref.href);
 }
 return target;
}
function classifyResponse(status,contentType,body){
 var text=String(body||'').replace(/^\uFEFF/,'').trim();
 var isPlaylist=text.indexOf('#EXTM3U')===0||/mpegurl/i.test(contentType||'');
 return {status:Number(status)||0,ok:Number(status)>=200&&Number(status)<300,contentType:String(contentType||''),isPlaylist:isPlaylist,looksLikeHtml:/^(<!doctype html|<html|<head|<body)/i.test(text),bytes:typeof body==='string'?new TextEncoder().encode(body).length:0};
}
function summarizePlaylist(parsed){
 return {kind:parsed.kind,variants:(parsed.variants||[]).length,segments:(parsed.segments||[]).length,renditions:(parsed.renditions||[]).length,encrypted:(parsed.keys||[]).some(function(k){return k.method&&k.method!=='NONE';}),endList:!!(parsed.metadata&&parsed.metadata.endList)};
}
return {normalizeBase:normalizeBase,buildProxyUrl:buildProxyUrl,classifyResponse:classifyResponse,summarizePlaylist:summarizePlaylist};
});
