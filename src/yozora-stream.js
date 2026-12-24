(function(root){
'use strict';
function normalize(value){
  return String(value||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}
function isUsableTitle(value){
  var title=normalize(value);
  return !!title && title!=='unknown' && title!=='unknown anime' && title!=='untitled';
}
function StreamOrchestrator(options){
  options=options||{};
  this.workerBase=String(options.workerBase||'').replace(/\/$/,'');
  this.proxyBase=options.proxyBase||this.workerBase+'/proxy/stream';
  this.fetch=options.fetch||(typeof root.fetch==='function'?root.fetch.bind(root):null);
  this.episode=Number(options.episode)||1;
  this.mode=options.mode==='dub'?'dub':'sub';
  this.resumeAt=Number(options.resumeAt)||0;
  this.onState=options.onState||function(){};
  this.onLog=options.onLog||function(){};
  this.onResults=options.onResults||function(){};
  this.onSelected=options.onSelected||function(){};
  this.onSources=options.onSources||function(){};
  this.onError=options.onError||function(){};
  this.selected=null;
  this.query='';
  this.sequence=0;
}
StreamOrchestrator.prototype.current=function(sequence){return sequence===this.sequence;};
StreamOrchestrator.prototype.requestJson=async function(path,label){
  if(typeof this.fetch!=='function')throw new Error('Fetch is unavailable in this browser.');
  var controller=typeof AbortController==='function'?new AbortController():null;
  var timer=controller?setTimeout(function(){controller.abort();},15000):null;
  var response,raw;
  try{
    response=await this.fetch(this.workerBase+path,{mode:'cors',credentials:'omit',cache:'no-store',signal:controller?controller.signal:undefined});
    raw=await response.text();
  }catch(error){
    if(error&&error.name==='AbortError')throw new Error(label+' timed out after 15 seconds');
    throw new Error(label+' connection failed · '+(error&&error.message||'network error'));
  }finally{if(timer)clearTimeout(timer);}
  var data;
  try{data=JSON.parse(raw);}catch(error){throw new Error(label+' returned non-JSON HTTP '+response.status);}
  if(!response.ok)throw new Error(label+' HTTP '+response.status+' · '+(data.error||'request failed'));
  return data;
};
StreamOrchestrator.prototype.setMode=function(mode){this.mode=mode==='dub'?'dub':'sub';return this.mode;};
StreamOrchestrator.prototype.search=async function(query,options){
  options=options||{};
  var value=String(query||'').trim(),seq=++this.sequence;
  this.query=value;
  this.selected=null;
  if(!isUsableTitle(value)){
    var emptyError=new Error('Enter an anime title before searching.');
    this.onState(emptyError.message,'bad');this.onResults([],value);this.onError(emptyError);
    return {results:[],error:emptyError};
  }
  this.onState('Searching title index…','');
  this.onLog('Title search · '+value);
  try{
    var data=await this.requestJson('/provider/anime-search?q='+encodeURIComponent(value),'Xanime title search');
    if(!this.current(seq))return {stale:true,results:[]};
    var items=Array.isArray(data.results)?data.results:[];
    this.onResults(items,value);
    if(!items.length){
      this.onState('No title matches found for '+value+'. Search another title or choose a valid series first.','bad');
      this.onLog('No title matches · '+value+' · provider fallback was not started.');
      return {results:[],query:value};
    }
    if(options.autoSelect){
      var key=normalize(value);
      var exact=items.find(function(item){return normalize(item.title)===key;});
      if(exact){this.select(exact);return {results:items,selected:exact};}
    }
    this.onState(items.length+' title match(es) found. Choose the correct series.','good');
    return {results:items,query:value};
  }catch(error){
    if(!this.current(seq))return {stale:true,results:[]};
    this.onState('Title search failed · '+error.message,'bad');
    this.onLog('Title search error · '+error.message);
    this.onError(error);
    return {results:[],error:error};
  }
};
StreamOrchestrator.prototype.select=function(item){
  if(!item||!item.title||!isUsableTitle(item.title)){
    throw new Error('A valid matched anime title is required before resolving an episode.');
  }
  this.sequence++;
  this.selected={
    id:Number(item.id)||0,
    malId:Number(item.malId||item.mal_id)||0,
    title:String(item.title),
    path:item.path||item.seriesPath||''
  };
  this.onSelected(this.selected);
  this.onState('Matched '+this.selected.title+'. Ready to resolve episode '+this.episode+'.','good');
  return this.selected;
};
StreamOrchestrator.prototype.normalizeSources=function(data,provider,referer){
  var self=this;
  return (Array.isArray(data.sources)?data.sources:[]).filter(function(source){return source&&source.url;}).map(function(source){
    return {url:source.url,referer:source.referer||data.referer||referer,proxyBase:self.proxyBase,provider:provider,subtitles:Array.isArray(source.subtitles)?source.subtitles:[]};
  });
};
StreamOrchestrator.prototype.publishSources=function(sources,provider,sequence){
  if(!this.current(sequence))return {stale:true};
  if(!sources.length)throw new Error(provider+' returned no playable sources.');
  this.onSources(sources,{provider:provider,episode:this.episode,mode:this.mode,resumeAt:this.resumeAt,selected:this.selected});
  this.onState(provider+' found '+sources.length+' source(s) for episode '+this.episode+'.','good');
  this.onLog(provider+' resolved episode '+this.episode+' · '+sources.length+' source(s).');
  return {sources:sources,provider:provider};
};
StreamOrchestrator.prototype.resolveXanime=async function(sequence){
  var item=this.selected,q=new URLSearchParams({
    anilistId:String(item.id),malId:String(item.malId||''),title:item.title,
    ep:String(this.episode),type:this.mode,seriesPath:item.path||''
  });
  var data=await this.requestJson('/provider/xanime?'+q.toString(),'Xanime provider');
  if(!this.current(sequence))return {stale:true};
  if(!data.found&&(!Array.isArray(data.sources)||!data.sources.length))throw new Error(data.message||'Xanime did not find this episode.');
  return this.publishSources(this.normalizeSources(data,'Xanime','https://xanime.me/'),'Xanime',sequence);
};
StreamOrchestrator.prototype.resolveAnimeParadise=async function(sequence,reason){
  if(this.mode!=='sub')throw new Error('AnimeParadise supports Sub only.');
  this.onState('Checking AnimeParadise…','');
  this.onLog('Fallback started · AnimeParadise · '+(reason||'Xanime unavailable'));
  var q=new URLSearchParams({title:this.selected.title,ep:String(this.episode),type:'sub'});
  var data=await this.requestJson('/provider/animeparadise?'+q.toString(),'AnimeParadise provider');
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!data.available)throw new Error(data.message||'AnimeParadise has no playable episode.');
  return this.publishSources(this.normalizeSources(data,'AnimeParadise','https://animeparadise.moe/'),'AnimeParadise',sequence);
};
StreamOrchestrator.prototype.resolveMegaPlay=async function(sequence,reason){
  this.onState('Checking MegaPlay…','');
  this.onLog('Fallback started · MegaPlay · '+(reason||'alternate provider'));
  var media=this.selected;
  if(!media.id){
    var identity=await this.requestJson('/provider/anime-identity?q='+encodeURIComponent(media.title),'Anime identity lookup');
    if(!this.current(sequence))return {stale:true};
    var key=normalize(media.title),items=Array.isArray(identity.results)?identity.results:[];
    media=items.find(function(item){return normalize(item.title)===key;})||null;
    if(!media||!media.id)throw new Error('No confident AniList match found for MegaPlay.');
  }
  var q=new URLSearchParams({anilistId:String(media.id),ep:String(this.episode),type:this.mode});
  var data=await this.requestJson('/provider/megaplay?'+q.toString(),'MegaPlay provider');
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!data.available)throw new Error(data.message||'MegaPlay has no playable episode.');
  return this.publishSources(this.normalizeSources(data,'MegaPlay','https://megaplay.buzz/'),'MegaPlay',sequence);
};
StreamOrchestrator.prototype.resolveFallback=async function(sequence,reason){
  var firstError=null;
  if(this.mode==='sub'){
    try{return await this.resolveAnimeParadise(sequence,reason);}
    catch(error){if(!this.current(sequence))return {stale:true};firstError=error;this.onLog('AnimeParadise unavailable · '+error.message);}
  }
  try{return await this.resolveMegaPlay(sequence,firstError?firstError.message:reason);}
  catch(error){if(!this.current(sequence))return {stale:true};throw new Error((firstError?'AnimeParadise: '+firstError.message+' · ':'')+'MegaPlay: '+error.message);}
};
StreamOrchestrator.prototype.resolve=async function(options){
  options=options||{};
  if(!this.selected)throw new Error('Search and select a valid anime title before resolving an episode.');
  var seq=++this.sequence;
  this.onState('Resolving '+this.mode.toUpperCase()+' · episode '+this.episode+'…','');
  try{
    var result=await this.resolveXanime(seq);
    if(result&&result.stale)return result;
    return result;
  }catch(error){
    if(!this.current(seq))return {stale:true};
    this.onLog('Xanime unavailable · '+error.message);
    try{return await this.resolveFallback(seq,error.message);}
    catch(fallbackError){
      if(!this.current(seq))return {stale:true};
      this.onState('No playable source · '+fallbackError.message,'bad');
      this.onError(fallbackError);
      if(options.throwOnError)throw fallbackError;
      return {error:fallbackError};
    }
  }
};
StreamOrchestrator.prototype.resolveAlternate=function(){
  if(!this.selected)throw new Error('Select a valid anime title before trying alternate providers.');
  var seq=++this.sequence;
  var self=this;
  return this.resolveFallback(seq,'manual alternate provider requested').catch(function(error){
    if(self.current(seq)){self.onState(error.message,'bad');self.onError(error);}
    return {error:error};
  });
};
StreamOrchestrator.prototype.cancel=function(){this.sequence++;};
root.YozoraStreamOrchestrator=StreamOrchestrator;
})(typeof window!=='undefined'?window:this);
