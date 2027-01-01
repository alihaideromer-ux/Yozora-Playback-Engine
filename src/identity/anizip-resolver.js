(function(root){
'use strict';

var DEFAULT_ENDPOINT='https://api.ani.zip/mappings';

function positiveId(value){
  var id=Number(value);
  return Number.isSafeInteger(id)&&id>0?id:0;
}

function normalizeMapping(payload){
  var source=payload&&payload.mappings&&typeof payload.mappings==='object'?payload.mappings:{};
  var mappings={};
  Object.keys(source).forEach(function(key){
    var value=source[key];
    if(value!==null&&value!==undefined&&value!=='')mappings[key]=value;
  });
  var anilistId=positiveId(mappings.anilist_id);
  var malId=positiveId(mappings.mal_id);
  return {
    anilistId:anilistId,
    malId:malId,
    ids:mappings,
    titles:payload&&payload.titles&&typeof payload.titles==='object'?payload.titles:{},
    episodes:payload&&payload.episodes&&typeof payload.episodes==='object'?payload.episodes:{},
    raw:payload
  };
}

function AniZipIdentityResolver(options){
  options=options||{};
  this.fetch=options.fetch||(root&&typeof root.fetch==='function'?root.fetch.bind(root):null);
  this.endpoint=String(options.endpoint||DEFAULT_ENDPOINT);
  if(this.endpoint.charAt(this.endpoint.length-1)==='/')this.endpoint=this.endpoint.slice(0,-1);
  this.timeoutMs=Math.max(1000,Number(options.timeoutMs)||12000);
}

AniZipIdentityResolver.prototype.resolveByAniListId=async function(value){
  var id=positiveId(value);
  if(!id)throw new Error('A positive AniList ID is required for AniZip mapping.');
  if(typeof this.fetch!=='function')throw new Error('Fetch is unavailable; AniZip identity lookup cannot run.');
  var controller=typeof AbortController==='function'?new AbortController():null;
  var timer=controller?setTimeout(function(){controller.abort();},this.timeoutMs):null;
  try{
    var url=this.endpoint+'?anilist_id='+encodeURIComponent(String(id));
    var response=await this.fetch(url,{method:'GET',headers:{Accept:'application/json'},signal:controller?controller.signal:undefined});
    if(!response||!response.ok)throw new Error('AniZip mapping request failed'+(response&&response.status?' · HTTP '+response.status:'')+'.');
    var payload=await response.json();
    if(!payload||typeof payload!=='object'||Array.isArray(payload)||!payload.mappings||typeof payload.mappings!=='object'||Array.isArray(payload.mappings)){
      throw new Error('AniZip returned an invalid mapping response.');
    }
    var result=normalizeMapping(payload);
    if(!Object.keys(result.ids).length)throw new Error('AniZip returned no cross-database identifiers.');
    if(result.anilistId&&result.anilistId!==id)throw new Error('AniZip returned a different AniList identity than requested.');
    if(!result.anilistId)result.anilistId=id;
    return result;
  }catch(error){
    if(error&&error.name==='AbortError')throw new Error('AniZip mapping request timed out after '+Math.round(this.timeoutMs/1000)+' seconds.');
    throw error;
  }finally{if(timer)clearTimeout(timer);}
};

var api={AniZipIdentityResolver:AniZipIdentityResolver,normalizeMapping:normalizeMapping};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root)root.YozoraAniZipIdentityResolver=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
