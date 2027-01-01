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


function firstPositive(values){
  for(var i=0;i<values.length;i++){var id=positiveId(values[i]);if(id)return id;}
  return 0;
}
function normalizeCanonicalIdentity(input){
  input=input||{};
  var ids=Object.assign({},input.ids||{});
  var anilistId=firstPositive([input.anilistId,ids.anilist_id,ids.anilistId,input.id]);
  var malId=firstPositive([input.malId,ids.mal_id,ids.malId]);
  if(anilistId)ids.anilist_id=anilistId;
  if(malId)ids.mal_id=malId;
  var titles=input.titles&&typeof input.titles==='object'?input.titles:{};
  var aliases=Array.isArray(input.aliases)?input.aliases.slice():[];
  Object.keys(titles).forEach(function(key){
    var value=titles[key];
    if(typeof value==='string'&&value.trim()&&aliases.indexOf(value.trim())===-1)aliases.push(value.trim());
    else if(Array.isArray(value))value.forEach(function(item){if(typeof item==='string'&&item.trim()&&aliases.indexOf(item.trim())===-1)aliases.push(item.trim());});
    else if(value&&typeof value==='object')Object.keys(value).forEach(function(n){var item=value[n];if(typeof item==='string'&&item.trim()&&aliases.indexOf(item.trim())===-1)aliases.push(item.trim());});
  });
  var canonicalId=anilistId?'anilist:'+anilistId:(malId?'mal:'+malId:'');
  return {
    schemaVersion:1,canonicalId:canonicalId,
    ids:ids,titles:titles,aliases:aliases,
    episodes:input.episodes&&typeof input.episodes==='object'?input.episodes:{},
    providerIds:input.providerIds&&typeof input.providerIds==='object'?Object.assign({},input.providerIds):{},
    provenance:input.provenance||{source:'unknown'},
    resolvedAt:Number(input.resolvedAt)||0
  };
}
var PROVIDER_IDENTITY_ADAPTERS={
  MegaPlay:{supportedFields:['anilistId','malId','title'],requiredFields:['title']},
  Xanime:{supportedFields:['anilistId','malId','title','seriesPath'],requiredFields:['anilistId','title']},
  AnimeDunya:{supportedFields:['malId'],requiredFields:['malId']},
  AnimeGG:{supportedFields:['title','providerId'],requiredFields:['title']},
  AniZone:{supportedFields:['anilistId','title','providerId'],requiredFields:['title']},
  AnimeParadise:{supportedFields:['title','providerId'],requiredFields:['title']}
};
function projectProviderIdentity(provider,selected){
  selected=selected||{};
  var name=String(provider||''),adapter=PROVIDER_IDENTITY_ADAPTERS[name]||{supportedFields:[],requiredFields:[]},supported=adapter.supportedFields;
  var canonical=normalizeCanonicalIdentity(selected.identity&&selected.identity.canonical?selected.identity.canonical:{
    id:selected.id,malId:selected.malId,ids:selected.externalIds,titles:selected.identity&&selected.identity.titles,
    episodes:selected.identity&&selected.identity.episodes,providerIds:selected.providerIds
  });
  var providerId=(selected.providerIds&&selected.providerIds[name.toLowerCase()])||
    (String(selected.provider||'').toLowerCase()===name.toLowerCase()?selected.providerId:'')||'';
  var projection={
    provider:name,
    anilistId:canonical.ids.anilist_id||canonical.ids.anilistId||Number(selected.id)||0,
    malId:canonical.ids.mal_id||canonical.ids.malId||Number(selected.malId)||0,
    title:String(selected.title||''),
    providerId:providerId,
    seriesPath:name==='Xanime'?(selected.path||''):''
  };
  var missing=adapter.requiredFields.filter(function(field){
    var value=projection[field];
    return value===undefined||value===null||value===''||value===0;
  });
  return {provider:name,identity:projection,supportedFields:supported.slice(),requiredFields:adapter.requiredFields.slice(),missing:missing,ready:missing.length===0};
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

var api={AniZipIdentityResolver:AniZipIdentityResolver,normalizeMapping:normalizeMapping,normalizeCanonicalIdentity:normalizeCanonicalIdentity,projectProviderIdentity:projectProviderIdentity,providerAdapters:PROVIDER_IDENTITY_ADAPTERS};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root)root.YozoraAniZipIdentityResolver=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
