(function(root){
'use strict';
var MEDIA_EXTENSIONS=/\.(?:mp4|m4v|webm|ogv)(?:$|[?#])/i;
var HLS_EXTENSIONS=/\.m3u8(?:$|[?#])/i;
function parseHttpUrl(value){
  var raw=String(value||'').trim();
  if(!raw)throw new Error('Paste an embed or media URL first.');
  var parsed;
  try{parsed=new URL(raw);}catch(error){throw new Error('The source URL is not valid.');}
  if(parsed.protocol!=='http:'&&parsed.protocol!=='https:')throw new Error('Only HTTP(S) source URLs are supported.');
  if(parsed.username||parsed.password)throw new Error('URLs containing embedded credentials are not supported.');
  return parsed;
}
function classify(value){
  var url=parseHttpUrl(value),href=url.href;
  if(HLS_EXTENSIONS.test(url.pathname+url.search))return {kind:'hls',url:href,reason:'HLS playlist URL'};
  if(MEDIA_EXTENSIONS.test(url.pathname+url.search))return {kind:'media',url:href,reason:'Direct media URL'};
  return {kind:'embed',url:href,reason:'External player page; source type is not exposed by the URL'};
}
function prepare(value,options){
  options=options||{};
  var result=classify(value);
  if(result.kind==='hls'||result.kind==='media'){
    result.source={
      url:result.url,
      provider:String(options.provider||'Embed source'),
      referer:options.referer||undefined,
      proxyBase:options.proxyBase||undefined
    };
  }else{
    result.frame={
      src:result.url,
      title:String(options.title||'External video player'),
      allow:'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowFullscreen:true,
      referrerPolicy:'strict-origin-when-cross-origin'
    };
  }
  return result;
}
function mountFrame(target,prepared,doc){
  if(!target)throw new Error('An iframe target element is required.');
  if(!prepared||prepared.kind!=='embed'||!prepared.frame)throw new Error('A prepared embed-player URL is required.');
  doc=doc||(target.ownerDocument)||(typeof document!=='undefined'?document:null);
  if(!doc)throw new Error('A document is required to create the embed player.');
  var frame=doc.createElement('iframe');
  frame.src=prepared.frame.src;
  frame.title=prepared.frame.title;
  frame.allow=prepared.frame.allow;
  frame.allowFullscreen=true;
  frame.referrerPolicy=prepared.frame.referrerPolicy;
  frame.loading='lazy';
  frame.setAttribute('allowfullscreen','');
  frame.setAttribute('title',prepared.frame.title);
  frame.style.width='100%';
  frame.style.height='100%';
  frame.style.border='0';
  frame.style.display='block';
  while(target.firstChild)target.removeChild(target.firstChild);
  target.appendChild(frame);
  return frame;
}
function clearFrame(target){
  if(!target)return;
  while(target.firstChild)target.removeChild(target.firstChild);
}
root.YozoraEmbedAdapter={
  classify:classify,
  prepare:prepare,
  mountFrame:mountFrame,
  clearFrame:clearFrame
};
})(typeof window!=='undefined'?window:this);
