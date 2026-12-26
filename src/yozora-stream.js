(function(root){
'use strict';
function normalize(value){
  return String(value||'').toLowerCase().normalize('NFKC').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function titleVariants(item){
  if(!item||typeof item!=='object')return [];
  var values=[],add=function(value){
    if(typeof value==='string'&&value.trim())values.push(value.trim());
  };
  ['title','english','englishTitle','english_title','romaji','romajiTitle','romaji_title','native','nativeTitle','native_title','japanese','japaneseTitle','japanese_title','canonicalTitle','alternativeTitle'].forEach(function(key){
    var value=item[key];
    if(typeof value==='string')add(value);
    else if(value&&typeof value==='object')Object.keys(value).forEach(function(n){add(value[n]);});
  });
  ['aliases','titles','synonyms'].forEach(function(key){
    var list=item[key];
    if(Array.isArray(list))list.forEach(add);
    else if(list&&typeof list==='object')Object.keys(list).forEach(function(n){add(list[n]);});
  });
  return values.filter(function(value,index){return values.indexOf(value)===index;});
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
  this.sessionKey=String(options.sessionKey||'yozora_playback_session_v1');
  this.sessionTtlMs=Math.max(60000,Number(options.sessionTtlMs)||6*60*60*1000);
  this.storage=options.storage||(root&&root.localStorage?root.localStorage:null);
  this.restoreEnabled=options.restoreSession!==false;
  this.onState=options.onState||function(){};
  this.onLog=options.onLog||function(){};
  this.onResults=options.onResults||function(){};
  this.onSelected=options.onSelected||function(){};
  this.onSources=options.onSources||function(){};
  this.onError=options.onError||function(){};
  this.selected=null;
  this.providerCursor=-1;
  this.query='';
  this.sequence=0;
  this.restoringSession=false;
  this.restoringProvider=null;
}
StreamOrchestrator.prototype.current=function(sequence){return sequence===this.sequence;};
StreamOrchestrator.prototype.requestJson=async function(path,label,timeoutMs){
  if(typeof this.fetch!=='function')throw new Error('Fetch is unavailable in this browser.');
  var controller=typeof AbortController==='function'?new AbortController():null;
  var timeout=Number(timeoutMs)||15000;
  var timer=controller?setTimeout(function(){controller.abort();},timeout):null;
  var response,raw;
  try{
    response=await this.fetch(this.workerBase+path,{mode:'cors',credentials:'omit',cache:'no-store',signal:controller?controller.signal:undefined});
    raw=await response.text();
  }catch(error){
    if(error&&error.name==='AbortError')throw new Error(label+' timed out after '+Math.round(timeout/1000)+' seconds');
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
  var value=String(query||'').trim(),seq=++this.sequence,self=this;
  this.query=value;
  this.selected=null;
  this.onResults([],value);
  if(!isUsableTitle(value)){
    var emptyError=new Error('Enter an anime title before searching.');
    this.onState(emptyError.message,'bad');this.onResults([],value);this.onError(emptyError);
    return {results:[],error:emptyError};
  }
  var providers=[
    {name:'Xanime',path:'/provider/anime-search?q=',label:'Xanime title index'},
    {name:'AnimeParadise',path:'/provider/animeparadise-search?q=',label:'AnimeParadise title search',timeout:22000},
    {name:'Kitsu',path:'/provider/anime-identity?q=',label:'Kitsu identity search'},
    {name:'AniList',path:'/provider/anilist-search?q=',label:'AniList title search'}
  ];
  this.onState('Resolving English, romaji and Japanese title variants across Xanime, AnimeParadise, Kitsu and AniList…','');
  this.onLog('Title search · '+value+' · 4 discovery sources');
  var outcomes=providers.map(function(provider){return {provider:provider,query:value,done:false};});
  var completed=0;
  function publishPartial(){
    if(!self.current(seq))return;
    var partial=[],partialSeen={};
    outcomes.forEach(function(outcome){
      if(!outcome.done||outcome.error||!outcome.data||!Array.isArray(outcome.data.results))return;
      outcome.data.results.filter(function(item){return item&&titleVariants(item).some(isUsableTitle);}).forEach(function(item){
        var aliases=titleVariants(item),title=typeof item.title==='string'?item.title:(aliases[0]||'');
        var id=Number(item.id||item.anilistId)||0,key=id?'id:'+id:'title:'+normalize(title);
        var score=Number(item.score)||0,wanted=normalize(value);
        aliases.forEach(function(alias){var normalized=normalize(alias);if(normalized===wanted)score=Math.max(score,100);else if(normalized&&(normalized.indexOf(wanted)!==-1||wanted.indexOf(normalized)!==-1))score=Math.max(score,84);});
        var candidate={id:id,malId:Number(item.malId||item.mal_id)||0,title:title,aliases:aliases,path:item.path||item.seriesPath||'',provider:item.provider||outcome.provider.name,providerId:item.providerId||item.kitsuId||'',score:score};
        if(!partialSeen[key]){partialSeen[key]=candidate;partial.push(candidate);}
        else aliases.forEach(function(alias){if(partialSeen[key].aliases.indexOf(alias)===-1)partialSeen[key].aliases.push(alias);});
      });
    });
    if(partial.length){
      partial.sort(function(a,b){return b.score-a.score;});
      self.onResults(partial,value);
      var available=outcomes.filter(function(x){return x.done&&!x.error&&x.data&&Array.isArray(x.data.results)&&x.data.results.length;}).map(function(x){return x.provider.name;});
      self.onState(partial.length+' title match(es) found so far across '+available.join(', ')+'. Still checking '+(providers.length-completed)+' source(s)…','good');
    }
  }
  await Promise.all(providers.map(async function(provider,index){
    var outcome=outcomes[index];
    try{
      outcome.data=await self.requestJson(provider.path+encodeURIComponent(value),provider.label,provider.timeout||15000);
    }catch(error){outcome.error=error;}
    finally{
      outcome.done=true;completed++;
      if(!outcome.error)self.onLog(provider.name+' title search · '+(outcome.data&&Array.isArray(outcome.data.results)?outcome.data.results.length:0)+' raw match(es).');
      else self.onLog(provider.name+' title search unavailable · '+outcome.error.message);
      publishPartial();
    }
  }));
  if(!this.current(seq))return {stale:true,results:[]};

  // Identity sources expose alternate names. Use those names to query the
  // streaming catalogues, so a Japanese query can still find an English-only index.
  var variants=[value],variantSeen={};
  variantSeen[normalize(value)]=true;
  outcomes.forEach(function(outcome){
    if(outcome.error||!outcome.data||!Array.isArray(outcome.data.results))return;
    if(outcome.provider.name!=='Kitsu'&&outcome.provider.name!=='AniList')return;
    outcome.data.results.forEach(function(item){
      titleVariants(item).forEach(function(alias){
        var key=normalize(alias);
        if(key&&!variantSeen[key]&&variants.length<5){variantSeen[key]=true;variants.push(alias);}
      });
    });
  });
  var aliasQueries=variants.slice(1);
  if(aliasQueries.length){
    this.onLog('Title identity expanded · '+aliasQueries.length+' alternate title variant(s) found.');
    var catalogueProviders=providers.slice(0,2);
    var expanded=await Promise.all(aliasQueries.reduce(function(tasks,alias){
      catalogueProviders.forEach(function(provider){
        tasks.push((async function(){
          try{
            var data=await self.requestJson(provider.path+encodeURIComponent(alias),provider.label+' alias search',provider.timeout||15000);
            return {provider:provider,data:data,query:alias};
          }catch(error){return {provider:provider,error:error,query:alias};}
        })());
      });
      return tasks;
    },[]));
    outcomes=outcomes.concat(expanded);
  }
  if(!this.current(seq))return {stale:true,results:[]};

  var failures=[],unique=[],seen={};
  outcomes.forEach(function(outcome){
    var provider=outcome.provider;
    if(outcome.error){
      failures.push(provider.name+' ('+outcome.query+'): '+outcome.error.message);
      self.onLog(provider.name+' title search unavailable · '+outcome.error.message);
      return;
    }
    var items=Array.isArray(outcome.data.results)?outcome.data.results:[];
    items.filter(function(item){return item&&titleVariants(item).some(isUsableTitle);}).forEach(function(item){
      var aliases=titleVariants(item);
      var title=typeof item.title==='string'?item.title:(aliases[0]||'');
      var wanted=normalize(value),score=Number(item.score)||0;
      aliases.forEach(function(alias){
        var normalized=normalize(alias);
        if(normalized===wanted)score=Math.max(score,100);
        else if(normalized&&(normalized.indexOf(wanted)!==-1||wanted.indexOf(normalized)!==-1))score=Math.max(score,84);
      });
      var id=Number(item.id||item.anilistId)||0;
      if(!id){
        var aliasKeys=aliases.map(normalize);
        var identityMatch=unique.find(function(existing){return existing.id&&existing.aliases.some(function(alias){return aliasKeys.indexOf(normalize(alias))!==-1;});});
        if(identityMatch)id=identityMatch.id;
      }
      var candidate={
        id:id,
        malId:Number(item.malId||item.mal_id)||0,
        title:title,
        aliases:aliases,
        path:item.path||item.seriesPath||'',
        provider:item.provider||provider.name,
        providerId:item.providerId||item.kitsuId||'',
        score:score
      };
      var key=id?'id:'+id:'provider:'+candidate.provider+':'+(candidate.providerId||normalize(title));
      if(!seen[key]){
        seen[key]=candidate;
        unique.push(candidate);
      }else{
        var existing=seen[key];
        candidate.aliases.forEach(function(alias){if(existing.aliases.indexOf(alias)===-1)existing.aliases.push(alias);});
        if(candidate.path&&!existing.path){existing.path=candidate.path;existing.provider=candidate.provider;}
        if(candidate.providerId&&!existing.providerId)existing.providerId=candidate.providerId;
        if(candidate.malId&&!existing.malId)existing.malId=candidate.malId;
        if(candidate.score>existing.score){
          var mergedAliases=existing.aliases.slice();
          Object.keys(candidate).forEach(function(name){existing[name]=candidate[name];});
          existing.aliases=mergedAliases;
        }
      }
    });
    self.onLog(provider.name+' title search · '+items.length+' raw match(es)'+(outcome.query!==value?' · alias: '+outcome.query:'')+'.');
  });
  if(!this.current(seq))return {stale:true,results:[]};
  if(unique.length){
    unique.sort(function(a,b){return b.score-a.score;});
    this.onResults(unique,value);
    var top=unique[0],second=unique[1];
    var usedProviders=outcomes.filter(function(x){return !x.error&&Array.isArray(x.data.results)&&x.data.results.length;}).map(function(x){return x.provider.name;}).filter(function(name,index,all){return all.indexOf(name)===index;});
    this.onState(unique.length+' title match(es) found across '+usedProviders.join(', ')+'. Choose the correct series.','good');
    this.onLog('Title discovery complete · '+unique.length+' unique match(es) · '+variants.length+' title variant(s) checked.');
    if(options.autoSelect&&top.score>=90&&(!second||top.score-second.score>=12)){
      this.select(top);
      this.onLog('High-confidence title match auto-selected · '+top.title+' · score '+top.score+'.');
      return {results:unique,selected:top,provider:top.provider,autoSelected:true,variants:variants};
    }
    return {results:unique,query:value,provider:unique[0].provider,failures:failures,variants:variants};
  }
  var detail=failures.length?' Some searches were unavailable: '+failures.join(' · '):'';
  this.onState('No title matches found across Xanime, AnimeParadise, Kitsu and AniList.'+detail,'bad');
  this.onLog('Title discovery exhausted all configured providers.');
  this.onResults([],value);
  return {results:[],query:value,failures:failures,variants:variants};
};
StreamOrchestrator.prototype.select=function(item){
  if(!item||!item.title||!isUsableTitle(item.title)){
    throw new Error('A valid matched anime title is required before resolving an episode.');
  }
  this.sequence++;
  this.providerCursor=-1;
  this.selected={
    id:Number(item.id)||0,
    malId:Number(item.malId||item.mal_id)||0,
    title:String(item.title),
    path:item.path||item.seriesPath||'',
    provider:item.provider||'Xanime',
    providerId:item.providerId||''
  };
  this.onSelected(this.selected);
  this.onState('Matched '+this.selected.title+'. Ready to resolve episode '+this.episode+'.','good');
  return this.selected;
};
StreamOrchestrator.prototype.readSession=function(){
  if(!this.storage||typeof this.storage.getItem!=='function')return null;
  try{
    var raw=this.storage.getItem(this.sessionKey);
    if(!raw)return null;
    var session=JSON.parse(raw);
    if(!session||session.version!==1||!session.selected||!session.selected.title)return null;
    if(Number(session.episode)!==this.episode)return null;
    if(Date.now()-Number(session.savedAt||0)>this.sessionTtlMs)return null;
    if(!this.providerOrder.includes(session.provider))return null;
    return session;
  }catch(error){this.onLog('Session restore unavailable · '+error.message);return null;}
};
StreamOrchestrator.prototype.saveSession=function(provider){
  if(!this.storage||typeof this.storage.setItem!=='function'||!this.selected)return false;
  var session={
    version:1,savedAt:Date.now(),episode:this.episode,mode:this.mode,provider:provider,
    selected:{
      id:Number(this.selected.id)||0,malId:Number(this.selected.malId)||0,
      title:String(this.selected.title),path:this.selected.path||'',
      provider:this.selected.provider||provider,providerId:this.selected.providerId||'',
      anikotoId:this.selected.anikotoId||''
    }
  };
  try{this.storage.setItem(this.sessionKey,JSON.stringify(session));return true;}
  catch(error){this.onLog('Session save unavailable · '+error.message);return false;}
};
StreamOrchestrator.prototype.clearSession=function(){
  if(!this.storage||typeof this.storage.removeItem!=='function')return false;
  try{this.storage.removeItem(this.sessionKey);return true;}catch(error){return false;}
};
StreamOrchestrator.prototype.restoreSession=async function(){
  if(!this.restoreEnabled)return {restored:false,reason:'disabled'};
  var session=this.readSession();
  if(!session)return {restored:false,reason:'no-valid-session'};
  this.mode=session.mode==='dub'?'dub':'sub';
  this.selected={
    id:Number(session.selected.id)||0,malId:Number(session.selected.malId)||0,
    title:String(session.selected.title),path:session.selected.path||'',
    provider:session.selected.provider||session.provider,
    providerId:session.selected.providerId||'',
    anikotoId:session.selected.anikotoId||''
  };
  this.onSelected(this.selected);
  this.onLog('Saved playback session found · '+this.selected.title+' · '+session.provider+' · episode '+this.episode+'.');
  this.onState('Restoring previous playback session…','');
  this.restoringSession=true;
  this.restoringProvider=session.provider;
  var index=this.providerOrder.indexOf(session.provider);
  this.providerCursor=index-1;
  try{
    var result=await this.resolveNextProvider('saved session restore');
    if(result&&!result.error&&!result.stale){
      var recoveredProvider=result.provider||session.provider;
      var recoveredByAlternate=recoveredProvider!==session.provider;
      this.restoringSession=false;
      this.restoringProvider=null;
      if(recoveredByAlternate)this.onLog('Playback session recovered via alternate provider · '+recoveredProvider+' (saved provider: '+session.provider+').');
      else this.onLog('Playback session restored · '+recoveredProvider+'.');
      return {restored:true,recovered:recoveredByAlternate,provider:recoveredProvider,savedProvider:session.provider,result:result,session:session};
    }
    this.onLog('Saved provider and remaining routes unavailable · running fresh title discovery.');
  }catch(error){this.onLog('Saved provider recovery failed · '+error.message+' · running fresh title discovery.');}
  this.restoringSession=false;
  this.restoringProvider=null;
  var discovered=await this.search(session.selected.title,{autoSelect:true});
  if(discovered&&discovered.selected){
    var fresh=await this.resolve();
    return {restored:!!(fresh&&!fresh.error&&!fresh.stale),fallback:true,result:fresh};
  }
  return {restored:false,fallback:true,reason:'discovery-failed'};
};
StreamOrchestrator.prototype.normalizeSources=function(data,provider,referer){
  var self=this;
  return (Array.isArray(data.sources)?data.sources:[]).filter(function(source){return source&&source.url;}).map(function(source){
    return {url:source.url,referer:source.referer||data.referer||referer,proxyBase:self.proxyBase,provider:provider,playbackProfile:provider==='MegaPlay'?'megaplay-reference':undefined,subtitles:Array.isArray(source.subtitles)?source.subtitles:[]};
  });
};
StreamOrchestrator.prototype.publishSources=function(sources,provider,sequence){
  if(!this.current(sequence))return {stale:true};
  if(!sources.length)throw new Error(provider+' returned no playable sources.');
  this.saveSession(provider);
  this.onSources(sources,{provider:provider,episode:this.episode,mode:this.mode,resumeAt:this.resumeAt,selected:this.selected,restored:!!this.restoringSession});
  this.onState(provider+' found '+sources.length+' source(s) for episode '+this.episode+'.','good');
  this.onLog(provider+' resolved episode '+this.episode+' · '+sources.length+' source(s).');
  return {sources:sources,provider:provider};
};
StreamOrchestrator.prototype.resolveMegaPlay=async function(sequence,reason){
  this.onState('Checking MegaPlay…','');
  this.onLog('Provider attempt 1/3 · MegaPlay · '+(reason||'primary provider'));
  var media=this.selected;
  var q=new URLSearchParams({
    anilistId:String(media.id||''),malId:String(media.malId||''),title:media.title,
    ep:String(this.episode),type:this.mode
  });
  var data=await this.requestJson('/provider/megaplay?'+q.toString(),'MegaPlay provider',35000);
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!data.available)throw new Error(data.message||'MegaPlay has no playable episode mapping.');
  if(data.anikotoId)this.selected.anikotoId=String(data.anikotoId);
  return this.publishSources(this.normalizeSources(data,'MegaPlay','https://megaplay.buzz/'),'MegaPlay',sequence);
};
StreamOrchestrator.prototype.resolveXanime=async function(sequence,reason){
  var item=this.selected;
  if(!item.id){
    var identity=await this.requestJson('/provider/anime-identity?q='+encodeURIComponent(item.title),'Anime identity lookup');
    if(!this.current(sequence))return {stale:true};
    var key=normalize(item.title),items=Array.isArray(identity.results)?identity.results:[];
    var mapped=items.find(function(row){return normalize(row.title)===key;})||items.find(function(row){return Number(row.score)>=90;});
    if(!mapped||!mapped.id)throw new Error('No confident AniList identity is available for Xanime.');
    item.id=Number(mapped.id)||0;item.malId=Number(mapped.malId)||item.malId||0;
  }
  this.onState('Checking Xanime…','');
  this.onLog('Provider attempt 2/3 · Xanime · '+(reason||'MegaPlay unavailable'));
  var q=new URLSearchParams({anilistId:String(item.id),malId:String(item.malId||''),title:item.title,
    ep:String(this.episode),type:this.mode,seriesPath:item.path||''});
  var data=await this.requestJson('/provider/xanime?'+q.toString(),'Xanime provider');
  if(!this.current(sequence))return {stale:true};
  if(!data.found&&(!Array.isArray(data.sources)||!data.sources.length))throw new Error(data.message||'Xanime did not find this episode.');
  return this.publishSources(this.normalizeSources(data,'Xanime','https://xanime.me/'),'Xanime',sequence);
};
StreamOrchestrator.prototype.resolveAnimeParadise=async function(sequence,reason){
  if(this.mode!=='sub')throw new Error('AnimeParadise supports Sub only.');
  this.onState('Checking AnimeParadise…','');
  this.onLog('Provider attempt 3/3 · AnimeParadise · '+(reason||'Xanime unavailable'));
  var q=new URLSearchParams({title:this.selected.title,ep:String(this.episode),type:'sub'});
  var data=await this.requestJson('/provider/animeparadise?'+q.toString(),'AnimeParadise provider',35000);
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!data.available)throw new Error(data.message||'AnimeParadise has no playable episode.');
  return this.publishSources(this.normalizeSources(data,'AnimeParadise','https://animeparadise.moe/'),'AnimeParadise',sequence);
};
StreamOrchestrator.prototype.providerOrder=['MegaPlay','Xanime','AnimeParadise'];
StreamOrchestrator.prototype.resolveNextProvider=async function(reason){
  var seq=++this.sequence,failures=[];
  while(this.providerCursor<this.providerOrder.length-1){
    this.providerCursor++;
    if(!this.current(seq))return {stale:true};
    var provider=this.providerOrder[this.providerCursor],result;
    try{
      if(provider==='MegaPlay')result=await this.resolveMegaPlay(seq,reason);
      else if(provider==='Xanime')result=await this.resolveXanime(seq,reason);
      else result=await this.resolveAnimeParadise(seq,reason);
      if(result&&result.stale)return result;
      return result;
    }catch(error){
      if(!this.current(seq))return {stale:true};
      failures.push(provider+': '+error.message);
      if(this.restoringSession){
        var savedRoute=provider===this.restoringProvider;
        this.onLog((savedRoute?'Saved provider route unavailable':'Session recovery provider unavailable')+' · '+provider+' · '+error.message);
        var nextProvider=this.providerOrder[this.providerCursor+1];
        if(nextProvider)this.onLog('Session recovery · trying next provider · '+nextProvider+'.');
      }else{
        this.onLog(provider+' unavailable · '+error.message);
      }
    }
  }
  if(!this.current(seq))return {stale:true};
  var error=new Error('All configured providers failed · '+failures.join(' · '));
  this.onState('All providers exhausted. No playable source was found.','bad');
  this.onLog('Provider chain exhausted · MegaPlay → Xanime → AnimeParadise.');
  this.onError(error);
  return {error:error,failures:failures};
};
StreamOrchestrator.prototype.resolve=async function(options){
  options=options||{};
  if(!this.selected)throw new Error('Search and select a valid anime title before resolving an episode.');
  this.providerCursor=-1;
  this.onState('Resolving '+this.mode.toUpperCase()+' · episode '+this.episode+'…','');
  return this.resolveNextProvider('initial provider resolution');
};
StreamOrchestrator.prototype.resolveAlternate=function(){
  if(!this.selected)throw new Error('Select a valid anime title before trying alternate providers.');
  return this.resolveNextProvider('manual alternate provider requested');
};
StreamOrchestrator.prototype.cancel=function(){this.sequence++;};
root.YozoraStreamOrchestrator=StreamOrchestrator;
})(typeof window!=='undefined'?window:this);
