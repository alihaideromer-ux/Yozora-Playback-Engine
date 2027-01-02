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
function matchesTitleVariant(item,query){
  var wanted=normalize(query);
  return !!wanted&&titleVariants(item).some(function(alias){return normalize(alias)===wanted;});
}
function isUsableTitle(value){
  var title=normalize(value);
  return !!title && title!=='unknown' && title!=='unknown anime' && title!=='untitled';
}
function StreamOrchestrator(options){
  options=options||{};
  this.workerBase=String(options.workerBase||'').replace(/\/$/,'');
  this.season=Number(options.season)||1;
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
  this.onResponse=options.onResponse||function(){};
  this.onRequest=options.onRequest||function(){};
  this.requestSequence=0;
  this.selected=null;
  this.providerCursor=-1;
  this.activeProvider=null;
  this.query='';
  this.sequence=0;
  this.discoveryController=null;
  this.restoringSession=false;
  this.restoringProvider=null;
  this.providerResolutionPromise=null;
  this.automaticFallbackExcludedProviders=Array.isArray(options.automaticFallbackExcludedProviders)?options.automaticFallbackExcludedProviders.slice():['AnimeGG','AniZone','AnimeParadise'];
  this.discoveryCache=Object.create(null);
  this.discoveryCacheTtlMs=Math.max(30000,Number(options.discoveryCacheTtlMs)||10*60*1000);
  this.identityCacheKey=String(options.identityCacheKey||'yozora_title_identity_cache_v1');
  this.identityCacheTtlMs=Math.max(60000,Number(options.identityCacheTtlMs)||24*60*60*1000);
  this.identityCacheLimit=Math.max(10,Number(options.identityCacheLimit)||120);
  this.discoveryCacheLimit=Math.max(10,Number(options.discoveryCacheLimit)||60);
  this.providerHealth=options.providerHealth||(root.YozoraProviderHealth?new root.YozoraProviderHealth({storage:options.healthStorage||this.storage,storageKey:options.healthStorageKey||'yozora_provider_health_v1'}):null);
  this.providerCapabilities=options.providerCapabilities||(root.YozoraProviderCapabilities?new root.YozoraProviderCapabilities({storage:options.capabilityStorage||this.storage,storageKey:options.capabilityStorageKey||'yozora_provider_capabilities_v1'}):null);
  this.sourceHealth=options.sourceHealth||(root.YozoraSourceHealth?new root.YozoraSourceHealth({storage:options.sourceHealthStorage||this.storage,storageKey:options.sourceHealthStorageKey||'yozora_source_health_v1'}):null);
  this.providerConfiguration=null;
  this.applyProviderConfiguration(options.providerConfig);
}
StreamOrchestrator.prototype.applyProviderConfiguration=function(input){
  var api=root.YozoraProviderConfig;
  if(!input&&api&&typeof api.load==='function')input=api.load({storage:this.storage});
  if(!api||!input)return null;
  this.providerConfiguration=api.normalize(input);
  this.providerOrder=api.ordered(this.providerConfiguration);
  this.automaticFallbackExcludedProviders=api.excluded(this.providerConfiguration);
  return this.providerConfiguration;
};
StreamOrchestrator.prototype.readRememberedIdentity=function(query){
  if(!this.storage||typeof this.storage.getItem!=='function')return null;
  var key=normalize(query),now=Date.now();
  if(!key)return null;
  try{
    var cache=JSON.parse(this.storage.getItem(this.identityCacheKey)||'{}');
    var row=cache&&cache[key];
    if(!row||!row.savedAt||now-Number(row.savedAt)>this.identityCacheTtlMs)return null;
    if(!row.item||!row.item.title||!isUsableTitle(row.item.title))return null;
    return row.item;
  }catch(ignore){return null;}
};
StreamOrchestrator.prototype.rememberIdentity=function(query,item){
  if(!this.storage||typeof this.storage.getItem!=='function'||typeof this.storage.setItem!=='function'||!item)return false;
  var key=normalize(query),title=String(item.title||'');
  if(!key||!isUsableTitle(title)||!(Number(item.id)>0||Number(item.malId)>0))return false;
  try{
    var cache=JSON.parse(this.storage.getItem(this.identityCacheKey)||'{}');
    if(!cache||typeof cache!=='object'||Array.isArray(cache))cache={};
    var safeItem={
      id:Number(item.id)||0,malId:Number(item.malId)||0,title:title,
      aliases:Array.isArray(item.aliases)?item.aliases.slice(0,30):[],
      path:String(item.path||''),provider:String(item.provider||''),
      providerId:String(item.providerId||''),
      providerIds:item.providerIds&&typeof item.providerIds==='object'?Object.assign({},item.providerIds):{},
      animeParadiseId:String(item.animeParadiseId||''),
      providers:Array.isArray(item.providers)?item.providers.slice(0,12):[],
      score:Number(item.score)||0
    };
    cache[key]={savedAt:Date.now(),item:safeItem};
    var keys=Object.keys(cache);
    keys.sort(function(a,b){return Number(cache[a].savedAt)-Number(cache[b].savedAt);});
    while(keys.length>this.identityCacheLimit)delete cache[keys.shift()];
    this.storage.setItem(this.identityCacheKey,JSON.stringify(cache));
    return true;
  }catch(ignore){return false;}
};
StreamOrchestrator.prototype.current=function(sequence){return sequence===this.sequence;};
StreamOrchestrator.prototype.getCurrentProvider=function(){return this.providerOrder[this.providerCursor]||null;};
StreamOrchestrator.prototype.getProviderHealth=function(){
  return this.providerHealth?this.providerHealth.list(this.providerOrder):this.providerOrder.map(function(provider){return {provider:provider,status:'unknown',available:true,remainingMs:0};});
};
StreamOrchestrator.prototype.getProviderCapabilities=function(){
  return this.providerCapabilities?this.providerCapabilities.list():[];
};
StreamOrchestrator.prototype.getProviderStatus=function(){
  var capabilities=this.getProviderCapabilities();
  var names=capabilities.map(function(item){return item.provider;});
  var health=this.providerHealth?this.providerHealth.list(names):names.map(function(provider){return {provider:provider,status:'unknown',available:true,remainingMs:0};});
  return capabilities.map(function(capability){
    var state=health.find(function(item){return item.provider===capability.provider;});
    return {provider:capability.provider,capabilities:capability,health:state||{status:'unknown',available:true,remainingMs:0}};
  });
};
StreamOrchestrator.prototype.getSourceHealth=function(sources){
  if(!this.sourceHealth)return [];
  return (Array.isArray(sources)?sources:[]).map(function(source){return {provider:source.provider||'',server:source.server||'',quality:source.quality||'',type:source.type||'',health:this.sourceHealth.get(source)};},this);
};
StreamOrchestrator.prototype.reportSourceFailure=function(source,error){
  if(!this.sourceHealth||!source)return null;
  var state=this.sourceHealth.recordFailure(source,error||new Error('Source playback failed'));
  this.onLog('Source health · '+(source.provider||'unknown')+' / '+(source.server||source.quality||source.type||'source')+' · '+state.status+' · '+state.failures+' failure(s)'+(state.remainingMs?' · cooldown '+Math.ceil(state.remainingMs/1000)+'s':'')+'.');
  return state;
};
StreamOrchestrator.prototype.reportSourceSuccess=function(source){
  if(!this.sourceHealth||!source)return null;
  var state=this.sourceHealth.recordSuccess(source);
  this.onLog('Source health · '+(source.provider||'unknown')+' / '+(source.server||source.quality||source.type||'source')+' · healthy.');
  return state;
};
StreamOrchestrator.prototype.supportsProviderMode=function(provider,mode){
  return !this.providerCapabilities||this.providerCapabilities.supports(provider,mode);
};
StreamOrchestrator.prototype.reportProviderSuccess=function(provider,stage){
  var kind=stage||'playback';
  if(this.providerHealth)this.providerHealth.recordSuccess(provider,kind);
  this.onLog('Provider health · '+provider+' '+(kind==='playback'?'playback healthy':'resolution healthy')+'.');
  return this.getProviderHealth();
};
StreamOrchestrator.prototype.reportProviderFailure=function(provider,stage,error){
  if(error&&error.providerNeutral){
    this.onLog('Provider health · '+provider+' unchanged · '+(error.code==='episode_unavailable'?'episode unavailable; not counted as an outage.':'neutral provider result.'));
    return this.getProviderHealth();
  }
  if(this.providerHealth){
    var message=String(error&&error.message||error||'Provider failed').replace(/https?:\/\/[^\s]+/gi,'[upstream URL]').slice(0,180);
    var safeError={message:message,status:Number(error&&error.status)||undefined,statusCode:Number(error&&error.statusCode)||undefined};
    var state=this.providerHealth.recordFailure(provider,stage||'playback',safeError);
    this.onLog('Provider health · '+provider+' '+state.status+' · '+state.consecutiveFailures+' consecutive failure(s)'+(state.remainingMs?' · cooldown '+Math.ceil(state.remainingMs/1000)+'s':'')+'.');
  }
  return this.getProviderHealth();
};
StreamOrchestrator.prototype.reportPlaybackFailure=function(provider,error){
  return this.reportProviderFailure(provider,'playback',error||new Error('Playback failed'));
};
StreamOrchestrator.prototype.reportPlaybackSuccess=function(provider){
  return this.reportProviderSuccess(provider,'playback');
};
StreamOrchestrator.prototype.requestJson=async function(path,label,timeoutMs,externalSignal){
  if(typeof this.fetch!=='function')throw new Error('Fetch is unavailable in this browser.');
  var timeout=Number(timeoutMs)||15000;
  var requestPath=String(path).split('?')[0];
  for(var attempt=0;attempt<2;attempt++){
    var attemptStartedAt=Date.now(),requestId=++this.requestSequence;
    try{this.onRequest({requestId:requestId,label:label,path:requestPath,attempt:attempt+1});}catch(ignoreRequestCallback){}
    var controller=typeof AbortController==='function'?new AbortController():null;
    var abortFromExternal=function(){if(controller)controller.abort();};
    if(externalSignal){
      if(externalSignal.aborted){var alreadyAborted=new Error('Discovery request cancelled.');alreadyAborted.name='AbortError';throw alreadyAborted;}
      externalSignal.addEventListener('abort',abortFromExternal,{once:true});
    }
    var timer=controller?setTimeout(function(){controller.abort();},timeout):null;
    var response,raw;
    try{
      response=await this.fetch(this.workerBase+path,{mode:'cors',credentials:'omit',cache:'no-store',signal:controller?controller.signal:undefined});
      raw=await response.text();
      try{
        var diagnosticBody=raw;
        if(requestPath==='/provider/megavid'){
          try{
            var diagnosticPayload=JSON.parse(raw);
            (Array.isArray(diagnosticPayload.sources)?diagnosticPayload.sources:[]).forEach(function(source){
              if(source&&typeof source.url==='string')source.url='[signed media URL]';
            });
            if(typeof diagnosticPayload.source==='string')diagnosticPayload.source='[signed media URL]';
            diagnosticBody=JSON.stringify(diagnosticPayload);
          }catch(ignoreMegaVidDiagnosticParse){}
        }
        this.onResponse({requestId:requestId,attempt:attempt+1,label:label,path:requestPath,status:response.status,ok:response.ok,elapsedMs:Date.now()-attemptStartedAt,body:diagnosticBody});
      }catch(ignoreResponseCallback){}
      var data;
      try{data=JSON.parse(raw);}catch(error){throw new Error(label+' returned non-JSON HTTP '+response.status+' · '+requestPath+' · '+(Date.now()-attemptStartedAt)+'ms');}
      if(!response.ok){
        var httpError=new Error(label+' HTTP '+response.status+' · '+(data.error||'request failed')+' · '+requestPath+' · '+(Date.now()-attemptStartedAt)+'ms');
        httpError.status=response.status;
        httpError.stage=data.stage||data.providerStage||data.diagnostics&&data.diagnostics.stage||'request';
        httpError.reason=data.reason||'';
        if(response.status===404&&(httpError.stage==='episode_resolution'||/episode_not_found|episode_unavailable|mapping_not_found/i.test(String(data.reason||data.code||'')))){
          httpError.providerNeutral=true;
          httpError.code='episode_unavailable';
        }
        if(data.diagnostics)httpError.diagnostics=data.diagnostics;
        if(data.provider)httpError.provider=data.provider;
        throw httpError;
      }
      return data;
    }catch(error){
      if(externalSignal&&externalSignal.aborted){var cancelled=new Error('Discovery request cancelled.');cancelled.name='AbortError';throw cancelled;}
      if(error&&error.name==='AbortError')throw new Error(label+' timed out after '+Math.round(timeout/1000)+' seconds · '+requestPath);
      var message=String(error&&error.message||'network error');
      var transient=!!error&&(error.name==='TypeError'||error.name==='NetworkError'||/failed to fetch|networkerror|load failed|network request failed|connection reset/i.test(message));
      if(transient){
        var elapsed=Date.now()-attemptStartedAt;
        this.onLog(label+' transport failure · '+requestPath+' · attempt '+(attempt+1)+'/2 · '+elapsed+'ms · '+(error.name||'Error')+' · '+message);
        if(attempt===0){
          if(externalSignal&&externalSignal.aborted){var retryCancelled=new Error('Discovery request cancelled.');retryCancelled.name='AbortError';throw retryCancelled;}
          this.onLog(label+' transient connection failure · retrying once…');
          await new Promise(function(resolve){setTimeout(resolve,250);});
          continue;
        }
        throw new Error(label+' connection failed after retry · '+message+' · '+requestPath+' · '+elapsed+'ms');
      }
      throw error;
    }finally{
      if(timer)clearTimeout(timer);
      if(externalSignal)externalSignal.removeEventListener('abort',abortFromExternal);
    }
  }
  throw new Error(label+' connection failed · network error');
};
StreamOrchestrator.prototype.setMode=function(mode){this.mode=mode==='dub'?'dub':'sub';return this.mode;};
StreamOrchestrator.prototype.search=async function(query,options){
  options=options||{};
  if(this.discoveryController){this.discoveryController.abort();this.discoveryController=null;}
  var discoveryController=typeof AbortController==='function'?new AbortController():null;
  this.discoveryController=discoveryController;
  var value=String(query||'').trim(),seq=++this.sequence,self=this;
  var selectedProvider=String(options.provider||'All'),allProviders=selectedProvider==='All';
  var normalizedQuery=normalize(value),cacheKey=normalizedQuery+'|'+selectedProvider.toLowerCase();
  this.query=value;
  if(options.autoSelect){
    var rememberedIdentity=this.readRememberedIdentity(value);
    if(rememberedIdentity){
      this.onResults([rememberedIdentity],value);
      this.select(rememberedIdentity);
      this.onLog('Identity cache hit · '+rememberedIdentity.title+' · canonical title mapping reused · 0 discovery requests.');
      this.onState('Remembered title identity restored · '+rememberedIdentity.title+'.','good');
      return {results:[rememberedIdentity],query:value,selected:this.selected,autoSelected:true,cachedIdentity:true,pending:false,failures:[],variants:[value]};
    }
  }
  this.selected=null;
  this.onResults([],value);
  if(!isUsableTitle(value)){
    var emptyError=new Error('Enter an anime title before searching.');
    this.onState(emptyError.message,'bad');this.onResults([],value);this.onError(emptyError);
    return {results:[],error:emptyError};
  }

  // A recent completed search is cheaper and more reliable than repeating
  // upstream requests. Cache is instance-local and bounded to avoid storage growth.
  var cached=this.discoveryCache[cacheKey],now=Date.now();
  if(cached&&now-cached.savedAt<cached.ttl){
    var cachedResults=cached.results.map(function(item){
      var copy={};Object.keys(item).forEach(function(key){copy[key]=Array.isArray(item[key])?item[key].slice():item[key];});return copy;
    });
    this.onResults(cachedResults,value);
    this.onState(cachedResults.length?cachedResults.length+' cached title match(es) found.':'No cached title matches found.','good');
    this.onLog('Title discovery cache hit · '+value+' · '+cachedResults.length+' match(es).');
    var cachedResult={results:cachedResults,query:value,failures:cached.failures.slice(),variants:cached.variants.slice(),cached:true,pending:false};
    if(options.autoSelect&&cachedResults.length){
      var cachedCandidate=null;
      if(options.exactTitleMatch){
        var cachedExact=cachedResults.filter(function(item){return matchesTitleVariant(item,value);});
        if(cachedExact.length===1)cachedCandidate=cachedExact[0];
      }else{
        var cachedTop=cachedResults[0],cachedSecond=cachedResults[1];
        if(cachedTop.score>=90&&(!cachedSecond||cachedTop.score-cachedSecond.score>=12))cachedCandidate=cachedTop;
      }
      if(cachedCandidate){this.select(cachedCandidate);cachedResult.selected=this.selected;cachedResult.autoSelected=true;}
    }
    return cachedResult;
  }

  // Only the currently retained catalogue adapter participates in discovery.
  // Unreliable playback providers remain available for direct Lab investigation.
  var catalogueProviders=[
    {name:'Xanime',path:'/provider/anime-search?q=',label:'Xanime title index',timeout:12000,catalogue:true}
  ];
  var parkedCatalogueProviders=[
    {name:'AnimeGG',path:'/provider/animegg-search?q=',label:'AnimeGG title index',timeout:18000,catalogue:true},
    {name:'AniZone',path:'/provider/anizone-search?q=',label:'AniZone title index',timeout:18000,catalogue:true},
    {name:'AnimeParadise',path:'/provider/animeparadise-search?q=',label:'AnimeParadise title search',timeout:22000,catalogue:true}
  ];
  // AniList is temporarily excluded from automatic discovery because its
  // Worker endpoint is currently returning HTTP 502/manual-block responses.
  // Keep Kitsu as the canonical identity source alongside the Xanime catalogue.
  var identityProviders=[
    {name:'Kitsu',path:'/provider/anime-identity?q=',label:'Kitsu identity search',timeout:12000}
  ];
  var providers=allProviders?catalogueProviders.concat(identityProviders):
    catalogueProviders.concat(parkedCatalogueProviders).filter(function(provider){return provider.name===selectedProvider;}).concat(identityProviders);
  var unique=[],seen=Object.create(null),failures=[],variants=[value],variantSeen=Object.create(null);
  variantSeen[normalizedQuery]=true;
  var firstUsefulResolve,firstConfidentResolve;
  var firstUseful=new Promise(function(resolve){firstUsefulResolve=resolve;});
  var firstConfident=new Promise(function(resolve){firstConfidentResolve=resolve;});
  var earlyResolved=false,confidentResolved=false;
  this.onState('Fast discovery · checking title indexes and identity sources concurrently…','');
  this.onLog('Title discovery · '+value+' · parallel lookup across '+providers.length+' sources ('+providers.map(function(provider){return provider.name;}).join(', ')+').');

  function cloneResults(){
    return unique.map(function(item){
      var copy={};Object.keys(item).forEach(function(key){copy[key]=Array.isArray(item[key])?item[key].slice():item[key];});return copy;
    });
  }
  function publishProgress(){
    unique.sort(function(a,b){return b.score-a.score;});
    if(self.current(seq))self.onResults(cloneResults(),value);
    if(unique.length&&!earlyResolved){
      earlyResolved=true;
      firstUsefulResolve({early:true,results:cloneResults(),query:value,failures:failures.slice(),variants:variants.slice()});
    }
    // For automatic playback, an exact match from a streaming catalogue is
    // sufficient to start the primary provider while slower identity sources
    // finish in the background. Weak/identity-only matches still wait for the
    // complete merge so alternate-title ambiguity is preserved.
    if(options.autoSelect&&options.exactTitleMatch&&!confidentResolved&&unique.length){
      var exactQuickMatches=unique.filter(function(item){return normalize(item.title)===normalizedQuery;});
      if(exactQuickMatches.length===1){
        confidentResolved=true;
        firstConfidentResolve({fastAuto:true,candidate:exactQuickMatches[0],results:cloneResults(),query:value,failures:failures.slice(),variants:variants.slice(),matchSource:'exact quick-title match'});
      }
    }
    if(options.autoSelect&&!options.exactTitleMatch&&!confidentResolved&&unique.length){
      var top=unique[0],second=unique[1];
      var exactCatalogueMatch=top.score>=100&&(
        top.providers.indexOf('Xanime')!==-1||top.providers.indexOf('AnimeGG')!==-1||top.providers.indexOf('AniZone')!==-1||top.providers.indexOf('AnimeParadise')!==-1
      );
      // Kitsu is an identity source, but its Worker response already carries
      // canonical AniList/MAL IDs. An exact Kitsu title identity can therefore
      // start MegaPlay directly; waiting for a streaming catalogue alias adds
      // latency without improving the ID used by the primary resolver.
      var exactKitsuIdentity=top.score>=100&&top.id>0&&top.providers.indexOf('Kitsu')!==-1;
      var unambiguous=!second||top.score-second.score>=12;
      if((exactCatalogueMatch||exactKitsuIdentity)&&unambiguous){
        confidentResolved=true;
        firstConfidentResolve({fastAuto:true,candidate:top,results:cloneResults(),query:value,failures:failures.slice(),variants:variants.slice(),matchSource:exactKitsuIdentity?'Kitsu identity':'streaming catalogue'});
      }
    }
  }
  function mergeOutcome(outcome){
    var provider=outcome.provider;
    if(outcome.error){
      var failure=provider.name+(outcome.query!==value?' ('+outcome.query+')':'')+': '+outcome.error.message;
      failures.push(failure);
      if(self.current(seq))self.onLog(provider.name+' title search unavailable · '+outcome.error.message);
      return;
    }
    var items=Array.isArray(outcome.data&&outcome.data.results)?outcome.data.results:[];
    items.filter(function(item){return item&&titleVariants(item).some(isUsableTitle);}).forEach(function(item){
      var aliases=titleVariants(item);
      var title=typeof item.title==='string'&&item.title.trim()?item.title.trim():(aliases[0]||'');
      var score=Number(item.score)||0,wanted=normalizedQuery;
      aliases.forEach(function(alias){
        var key=normalize(alias);
        if(key===wanted)score=Math.max(score,100);
        else if(key&&(key.indexOf(wanted)!==-1||wanted.indexOf(key)!==-1))score=Math.max(score,84);
      });
      var id=Number(item.anilistId||item.anilist_id||item.id)||0;
      var malId=Number(item.malId||item.mal_id)||0;
      var providerName=item.provider||provider.name;
      var providerId=String(item.providerId||item.kitsuId||item.provider_id||'');
      var providerIds={};
      if(providerId)providerIds[String(providerName).toLowerCase()]=providerId;
      var animeParadiseId=/anime\s*paradise/i.test(String(providerName))?providerId:'';
      var candidate={
        id:id,malId:malId,title:title,aliases:aliases.slice(),
        path:item.path||item.seriesPath||item.series_path||'',
        provider:providerName,providerId:providerId,providerIds:providerIds,
        animeParadiseId:animeParadiseId,
        providers:[providerName],score:score
      };
      var aliasKeys=aliases.map(normalize),existing=null;
      if(id)existing=seen['id:'+id]||null;
      if(!existing&&malId)existing=seen['mal:'+malId]||null;
      if(!existing){
        existing=unique.find(function(row){
          var identityCompatible=(!id||!row.id||id===row.id)&&(!malId||!row.malId||malId===row.malId);
          return identityCompatible&&row.aliases.some(function(alias){return aliasKeys.indexOf(normalize(alias))!==-1;});
        })||null;
      }
      if(!existing){
        var key=id?'id:'+id:(malId?'mal:'+malId:'title:'+normalize(title));
        existing=seen[key]||null;
        if(!existing){seen[key]=candidate;unique.push(candidate);return;}
      }
      if(id&&!existing.id)existing.id=id;
      if(malId&&!existing.malId)existing.malId=malId;
      aliases.forEach(function(alias){if(existing.aliases.indexOf(alias)===-1)existing.aliases.push(alias);});
      if(existing.providers.indexOf(providerName)===-1)existing.providers.push(providerName);
      if(!existing.providerIds)existing.providerIds={};
      if(providerId)existing.providerIds[String(providerName).toLowerCase()]=providerId;
      if(providerId&&!existing.providerId)existing.providerId=providerId;
      if(animeParadiseId&&!existing.animeParadiseId)existing.animeParadiseId=animeParadiseId;
      if(candidate.path&&!existing.path){existing.path=candidate.path;existing.provider=providerName;}
      if(score>existing.score){existing.score=score;if(title)existing.title=title;}
      if(candidate.path&&existing.provider!==providerName&&existing.providers.indexOf(providerName)!==-1&&!existing.path){
        existing.path=candidate.path;existing.provider=providerName;
      }
      if(id)seen['id:'+id]=existing;
      if(malId)seen['mal:'+malId]=existing;
    });
    if(self.current(seq))self.onLog(provider.name+' title search · '+items.length+' raw match(es)'+(outcome.query!==value?' · alias: '+outcome.query:'')+'.');
    publishProgress();
  }

  var initialTasks=providers.map(function(provider){
    return (async function(){
      try{
        var data=await self.requestJson(provider.path+encodeURIComponent(value),provider.label,provider.timeout,discoveryController&&discoveryController.signal);
        var outcome={provider:provider,data:data,query:value};mergeOutcome(outcome);return outcome;
      }catch(error){
        var failed={provider:provider,error:error,query:value};mergeOutcome(failed);return failed;
      }
    })();
  });

  var allPromise=Promise.all(initialTasks).then(async function(outcomes){
    // A high-confidence catalogue match may already have started playback.
    // Do not spend another round-trip expanding aliases after that selection.
    if(!self.current(seq))return {cancelled:true,results:cloneResults(),query:value};
    // Identity sources provide English, romaji and native aliases. Only expand
    // catalogue searches when the first pass is weak or empty, keeping the
    // common path to five configured sources instead of multiplying every search.
    var hasExactCatalogueIdentity=unique.some(function(item){
      var fromCatalogue=item.providers.indexOf('Xanime')!==-1||item.providers.indexOf('AnimeGG')!==-1||item.providers.indexOf('AniZone')!==-1||item.providers.indexOf('AnimeParadise')!==-1;
      return fromCatalogue&&item.score>=100&&matchesTitleVariant(item,value);
    });
    if(!hasExactCatalogueIdentity){
      outcomes.forEach(function(outcome){
        if(outcome.error||!outcome.data||!Array.isArray(outcome.data.results))return;
        if(outcome.provider.name!=='Kitsu'&&outcome.provider.name!=='AniList')return;
        outcome.data.results.forEach(function(item){
          titleVariants(item).forEach(function(alias){
            var key=normalize(alias);
            if(key&&!variantSeen[key]&&variants.length<4){variantSeen[key]=true;variants.push(alias);}
          });
        });
      });
      var aliasQueries=variants.slice(1);
      if(aliasQueries.length){
        if(self.current(seq))self.onLog('Identity expansion · '+aliasQueries.length+' alternate title(s) · catalogue retry.');
        var aliasProviders=providers.filter(function(provider){return provider.catalogue;});
        var aliasTasks=[];
        aliasQueries.forEach(function(alias){
          aliasProviders.forEach(function(provider){
            aliasTasks.push((async function(){
              try{
                var data=await self.requestJson(provider.path+encodeURIComponent(alias),provider.label+' alias search',provider.timeout,discoveryController&&discoveryController.signal);
                var outcome={provider:provider,data:data,query:alias};mergeOutcome(outcome);return outcome;
              }catch(error){
                var failed={provider:provider,error:error,query:alias};mergeOutcome(failed);return failed;
              }
            })());
          });
        });
        await Promise.all(aliasTasks);
      }
    }
    if(!self.current(seq))return {cancelled:true,results:cloneResults(),query:value};
    unique.sort(function(a,b){return b.score-a.score;});
    var finalResults=cloneResults();
    var ttl=finalResults.length?self.discoveryCacheTtlMs:Math.min(60000,self.discoveryCacheTtlMs);
    self.discoveryCache[cacheKey]={savedAt:Date.now(),ttl:ttl,results:finalResults,failures:failures.slice(),variants:variants.slice()};
    var cacheKeys=Object.keys(self.discoveryCache);
    if(cacheKeys.length>self.discoveryCacheLimit){
      cacheKeys.sort(function(a,b){return self.discoveryCache[a].savedAt-self.discoveryCache[b].savedAt;});
      cacheKeys.slice(0,cacheKeys.length-self.discoveryCacheLimit).forEach(function(key){delete self.discoveryCache[key];});
    }
    var result={results:finalResults,query:value,provider:finalResults[0]&&finalResults[0].provider,failures:failures.slice(),variants:variants.slice(),pending:false};
    if(self.current(seq)){
      self.onResults(finalResults,value);
      if(finalResults.length){
        var used=outcomes.filter(function(row){return !row.error&&Array.isArray(row.data.results)&&row.data.results.length;})
          .map(function(row){return row.provider.name;}).filter(function(name,index,list){return list.indexOf(name)===index;});
        self.onState(finalResults.length+' title match(es) found · '+used.join(', ')+'.','good');
        self.onLog('Title discovery complete · '+finalResults.length+' unique match(es) · '+variants.length+' title variant(s).');
      }else{
        var detail=failures.length?' Some sources were unavailable: '+failures.join(' · '):'';
        self.onState('No title matches found for '+(allProviders?'all providers':selectedProvider)+'.'+detail,'bad');
        self.onLog('Title discovery complete · no matches.');
      }
    }
    if(options.autoSelect&&finalResults.length){
      var top=finalResults[0],second=finalResults[1],candidate=null;
      if(options.exactTitleMatch){
        var exactAliases=finalResults.filter(function(item){return matchesTitleVariant(item,value);});
        if(exactAliases.length===1)candidate=exactAliases[0];
      }else if(top.score>=90&&(!second||top.score-second.score>=12))candidate=top;
      if(candidate){
        self.select(candidate);self.rememberIdentity(value,candidate);result.selected=self.selected;result.autoSelected=true;
        if(self.current(self.sequence))self.onLog('High-confidence title identity selected · '+candidate.title+' · score '+candidate.score+' · '+(options.exactTitleMatch?'exact alternate-title match':'confidence match')+'.');
      }
    }
    return result;
  }).catch(function(error){
    if(self.current(seq)){self.onState('Title discovery failed · '+error.message,'bad');self.onError(error);}
    return {results:cloneResults(),query:value,failures:failures.slice(),error:error,pending:false};
  });

  // Return as soon as one useful source has a candidate. Remaining sources and
  // alias lookups continue in the background and refresh onResults as they land.
  // Callers that need a definitive result (session restoration/auto-selection)
  // can request waitForAll.
  if(options.waitForAll)return await allPromise;
  if(options.autoSelect){
    var automatic=await Promise.race([firstConfident,allPromise]);
    if(automatic&&automatic.fastAuto&&this.current(seq)){
      this.select(automatic.candidate);
      this.rememberIdentity(value,automatic.candidate);
      this.onLog('High-confidence title identity selected · '+this.selected.title+' · score '+automatic.candidate.score+' · fast '+(automatic.matchSource||'match')+'.');
      this.onLog('Fast-path auto-selection · starting playback while remaining discovery requests are discarded.');
      return {results:automatic.results,query:value,provider:automatic.candidate.provider,failures:automatic.failures,variants:automatic.variants,selected:this.selected,autoSelected:true,partial:true,pending:false};
    }
    return automatic;
  }
  var first=await Promise.race([firstUseful,allPromise]);
  if(first&&first.early){
    if(this.current(seq)){
      this.onState(first.results.length+' early title match(es) found · checking remaining sources in background…','good');
      this.onLog('Fast-path discovery returned early · remaining providers continue in background.');
    }
    return {results:first.results,query:value,provider:first.results[0]&&first.results[0].provider,failures:first.failures,variants:first.variants,partial:true,pending:true};
  }
  return first;
};
StreamOrchestrator.prototype.select=function(item){
  if(!item||!item.title||!isUsableTitle(item.title)){
    throw new Error('A valid matched anime title is required before resolving an episode.');
  }
  if(this.discoveryController){this.discoveryController.abort();this.discoveryController=null;}
  this.sequence++;
  this.providerCursor=-1;
  this.selected={
    id:Number(item.id)||0,
    malId:Number(item.malId||item.mal_id)||0,
    title:String(item.title),
    path:item.path||item.seriesPath||'',
    provider:item.provider||'Xanime',
    providerId:item.providerId||'',
    providerIds:item.providerIds||{},
    animeParadiseId:item.animeParadiseId||item.providerIds&&item.providerIds.animeparadise||''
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
      providerIds:this.selected.providerIds&&typeof this.selected.providerIds==='object'?Object.assign({},this.selected.providerIds):{},
      animeParadiseId:this.selected.animeParadiseId||
        (this.selected.providerIds&&this.selected.providerIds.animeparadise)||'',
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
    providerIds:session.selected.providerIds&&typeof session.selected.providerIds==='object'?Object.assign({},session.selected.providerIds):{},
    animeParadiseId:session.selected.animeParadiseId||
      (session.selected.providerIds&&session.selected.providerIds.animeparadise)||'',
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
  data=data||{};
  var envelope=data.result&&typeof data.result==='object'?data.result:data;
  var rows=Array.isArray(data.sources)?data.sources:(data.source?[data.source]:(envelope.url||envelope.source?[envelope.source||envelope]:[]));
  return rows.map(function(raw){
    var source=typeof raw==='string'?{url:raw}:raw;
    if(!source||!(source.url||source.file||source.src))return null;
    var url=source.url||source.file||source.src;
    var type=source.type||(/\\.m3u8(?:$|[?#])/i.test(url)?'hls':(/\\.mp4(?:$|[?#])/i.test(url)?'mp4':''));
    var skipData=source.skip_data||source.skipData||source.skip||source.skipTimes||
      envelope.skip_data||envelope.skipData||envelope.skip||envelope.skipTimes||
      data.skip_data||data.skipData||data.skip||data.skipTimes||null;
    return {url:url,referer:source.referer||envelope.referer||data.referer||referer,proxyBase:self.proxyBase,provider:source.provider||envelope.provider||provider,type:type,isM3U8:type==='hls'||source.isM3U8===true,route:source.route||'',sourceEndpoint:source.sourceEndpoint||'',quality:source.quality||'',server:source.server||'',audio:source.audio||self.mode,intro:source.intro||source.intro_data||(skipData&&skipData.intro)||envelope.intro||envelope.intro_data||data.intro||data.intro_data||null,outro:source.outro||source.outro_data||(skipData&&skipData.outro)||envelope.outro||envelope.outro_data||data.outro||data.outro_data||null,playbackProfile:provider==='MegaPlay'?'megaplay-reference':undefined,subtitles:Array.isArray(source.subtitles)?source.subtitles:(Array.isArray(source.tracks)?source.tracks:(Array.isArray(data.tracks)?data.tracks:(Array.isArray(envelope.tracks)?envelope.tracks:[])))};
  }).filter(Boolean);
};
StreamOrchestrator.prototype.getPlaybackSessionId=function(){
  var identity=Number(this.selected&&this.selected.id)||0;
  if(identity)return 'anilist-'+identity+'-season-'+this.season+'-episode-'+this.episode;
  var mal=Number(this.selected&&this.selected.malId)||0;
  if(mal)return 'mal-'+mal+'-season-'+this.season+'-episode-'+this.episode;
  return 'title-'+normalize(this.selected&&this.selected.title||'unknown').replace(/\\s+/g,'-')+'-season-'+this.season+'-episode-'+this.episode;
};
StreamOrchestrator.prototype.publishSources=function(sources,provider,sequence){
  if(!this.current(sequence))return {stale:true};
  if(!sources.length)throw new Error(provider+' returned no playable sources.');
  this.saveSession(provider);
  if(this.providerCapabilities)this.providerCapabilities.observe(provider,sources,this.mode);
  var orderedSources=this.sourceHealth?this.sourceHealth.rank(sources):sources;
  if(orderedSources.some(function(source,index){return source!==sources[index];}))this.onLog('Source health · reordered candidates to prefer previously verified sources.');
  this.onSources(orderedSources,{provider:provider,episode:this.episode,mode:this.mode,resumeAt:this.resumeAt,sessionId:this.getPlaybackSessionId(),selected:this.selected,restored:!!this.restoringSession});
  this.onState(provider+' found '+sources.length+' source(s) for episode '+this.episode+'.','good');
  this.onLog(provider+' resolved episode '+this.episode+' · '+sources.length+' source(s).');
  return {sources:orderedSources,provider:provider};
};
function providerAvailabilityError(message,code){
  var error=new Error(message||'Provider has no matching episode.');
  error.providerNeutral=true;
  error.code=code||'episode_unavailable';
  return error;
}
StreamOrchestrator.prototype.resolveMegaPlay=async function(sequence,reason){
  this.onState('Checking MegaPlay…','');
  this.onLog('Provider attempt '+this.getAutomaticProviderAttempt('MegaPlay')+' · MegaPlay · '+(reason||'primary provider'));
  var media=this.selected;
  var q=new URLSearchParams({
    anilistId:String(media.id||''),malId:String(media.malId||''),title:media.title,
    ep:String(this.episode),type:this.mode
  });
  var data=await this.requestJson('/provider/megaplay?'+q.toString(),'MegaPlay provider',35000);
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!data.available)throw providerAvailabilityError(data.message||'MegaPlay has no playable episode mapping.','episode_unavailable');
  if(data.resolution){
    this.onLog('MegaPlay route discovery · '+Number(data.resolution.routesSucceeded||0)+'/'+Number(data.resolution.routesTried||0)+' route(s) resolved.');
    (Array.isArray(data.resolution.failures)?data.resolution.failures:[]).forEach(function(failure){
      this.onLog('MegaPlay route unavailable · '+(failure.route||'unknown route')+' · '+(failure.error||'unknown error'));
    },this);
  }
  if(data.anikotoId)this.selected.anikotoId=String(data.anikotoId);
  return this.publishSources(this.normalizeSources(data,'MegaPlay','https://megaplay.buzz/'),'MegaPlay',sequence);
};
StreamOrchestrator.prototype.resolveMegaVid=async function(sequence,reason){
  var media=this.selected;
  if(!media||!Number(media.id))throw providerAvailabilityError('MegaVid requires a canonical AniList ID for this title.','identity_unavailable');
  this.onState('Checking MegaVid…','');
  this.onLog('Provider attempt '+this.getAutomaticProviderAttempt('MegaVid')+' · MegaVid · '+(reason||'provider sequence'));
  var q=new URLSearchParams({anilistId:String(media.id),ep:String(this.episode),type:this.mode});
  var data=await this.requestJson('/provider/megavid?'+q.toString(),'MegaVid provider',25000);
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!Array.isArray(data.sources)||!data.sources.length)
    throw providerAvailabilityError(data.message||data.error||'MegaVid has no playable source for this episode.','episode_unavailable');
  this.onLog('MegaVid source · signed MP4 · '+data.sources.length+' candidate(s) · '+((data.subtitles||[]).length)+' subtitle track(s).');
  return this.publishSources(this.normalizeSources(data,'MegaVid','https://megavid.buzz/'),'MegaVid',sequence);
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
  this.onLog('Provider attempt '+this.getAutomaticProviderAttempt('Xanime')+' · Xanime · '+(reason||'MegaPlay unavailable'));
  if(item.path)this.onLog('Xanime identity fast path · reusing selected provider series path · skipping catalogue search.');
  var q=new URLSearchParams({anilistId:String(item.id),malId:String(item.malId||''),title:item.title,
    ep:String(this.episode),type:this.mode,seriesPath:item.path||''});
  var data=await this.requestJson('/provider/xanime?'+q.toString(),'Xanime provider');
  if(!this.current(sequence))return {stale:true};
  if(!data.found&&(!Array.isArray(data.sources)||!data.sources.length))throw providerAvailabilityError(data.message||'Xanime did not find this episode.','episode_unavailable');
  return this.publishSources(this.normalizeSources(data,'Xanime','https://xanime.me/'),'Xanime',sequence);
};
StreamOrchestrator.prototype.resolveAnimeDunya=async function(sequence,reason){
  if(this.mode!=='sub')throw new Error('AnimeDunya supports Sub only.');
  if(!this.selected.id&&!this.selected.malId){
    var noIdentity=new Error('AnimeDunya skipped · no AniList or MAL identity is available for this title.');
    noIdentity.providerNeutral=true;
    throw noIdentity;
  }
  this.onState('Checking AnimeDunya…','');
  this.onLog('Provider attempt '+this.getAutomaticProviderAttempt('AnimeDunya')+' · AnimeDunya · '+(reason||'Xanime unavailable'));
  var malId=Number(this.selected.malId)||0;
  if(!malId){
    this.onLog('AnimeDunya identity · resolving MAL ID through Kitsu mapping; AniList GraphQL is not used by the provider Worker.');
    try{
      var identity=await this.requestJson('/provider/anime-identity?q='+encodeURIComponent(this.selected.title),'AnimeDunya identity mapping',12000);
      if(!this.current(sequence))return {stale:true};
      var rows=Array.isArray(identity.results)?identity.results:[];
      var mapped=rows.find(function(row){return Number(row.id||row.anilistId)===Number(this.selected.id);},this)||
        rows.find(function(row){return normalize(row.title)===normalize(this.selected.title);},this);
      malId=Number(mapped&&mapped.malId)||0;
    }catch(identityError){
      var mappingError=new Error('MAL identity lookup unavailable · '+(identityError.message||'Kitsu mapping failed'));
      mappingError.providerNeutral=true;
      throw mappingError;
    }
    if(!malId){
      var missingIdentity=new Error('No MAL ID is available from Kitsu identity mapping; AnimeDunya lookup skipped.');
      missingIdentity.providerNeutral=true;
      throw missingIdentity;
    }
    this.selected.malId=malId;
    this.onLog('AnimeDunya identity · MAL '+malId+' resolved; continuing to AnimeDunya.');
  }
  var q=new URLSearchParams({
    malId:String(malId),
    ep:String(this.episode),
    type:'sub'
  });
  var data=await this.requestJson('/provider/animedunya?'+q.toString(),'AnimeDunya provider',30000);
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!data.available)throw providerAvailabilityError(data.error||data.message||'AnimeDunya has no playable Sub episode.','episode_unavailable');
  return this.publishSources(this.normalizeSources(data,'AnimeDunya','https://anime-dunya.com/'),'AnimeDunya',sequence);
};
StreamOrchestrator.prototype.resolveAnimeGG=async function(sequence,reason){
  this.onState('Checking AnimeGG…','');
  this.onLog('Provider attempt '+this.getAutomaticProviderAttempt('AnimeGG')+' · AnimeGG · '+(reason||'Xanime unavailable'));
  var animeGGId=this.selected.providerIds&&this.selected.providerIds.animegg||
    (String(this.selected.provider||'').toLowerCase()==='animegg'?this.selected.providerId:'');
  if(animeGGId)this.onLog('AnimeGG identity fast path · reusing its provider-specific series slug · skipping catalogue search.');
  var q=new URLSearchParams({title:this.selected.title,providerId:animeGGId||'',anilistId:String(this.selected.id||''),malId:String(this.selected.malId||''),ep:String(this.episode),type:this.mode});
  var data=await this.requestJson('/provider/animegg?'+q.toString(),'AnimeGG provider',35000);
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!data.available)throw providerAvailabilityError(data.message||'AnimeGG has no playable episode.','episode_unavailable');
  return this.publishSources(this.normalizeSources(data,'AnimeGG','https://www.animegg.org/'),'AnimeGG',sequence);
};
StreamOrchestrator.prototype.resolveAniZone=async function(sequence,reason){
  if(this.mode!=='sub')throw new Error('AniZone supports Sub only.');
  this.onState('Checking AniZone…','');
  this.onLog('Provider attempt '+this.getAutomaticProviderAttempt('AniZone')+' · AniZone · '+(reason||'Xanime unavailable'));
  var aniZoneId=this.selected.providerIds&&this.selected.providerIds.anizone||
    (String(this.selected.provider||'').toLowerCase()==='anizone'?this.selected.providerId:'');
  if(aniZoneId)this.onLog('AniZone identity fast path · reusing selected provider series slug · skipping catalogue search.');
  var q=new URLSearchParams({
    anilistId:String(this.selected.id||''),
    malId:String(this.selected.malId||''),
    title:this.selected.title,
    providerId:aniZoneId||'',
    ep:String(this.episode),
    type:'sub'
  });
  var data=await this.requestJson('/provider/anizone?'+q.toString(),'AniZone provider',35000);
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!data.available)throw providerAvailabilityError(data.message||'AniZone has no playable Sub episode.','episode_unavailable');
  return this.publishSources(this.normalizeSources(data,'AniZone','https://anizone.to/'),'AniZone',sequence);
};
StreamOrchestrator.prototype.resolveAnimeParadise=async function(sequence,reason){
  if(this.mode!=='sub')throw new Error('AnimeParadise supports Sub only.');
  this.onState('Checking AnimeParadise…','');
  this.onLog('Provider attempt '+this.getAutomaticProviderAttempt('AnimeParadise')+' · AnimeParadise · '+(reason||'AnimeGG unavailable'));
  var animeParadiseId=this.selected.animeParadiseId||
    (this.selected.providerIds&&this.selected.providerIds.animeparadise)||
    (String(this.selected.provider||'').toLowerCase()==='animeparadise'?this.selected.providerId:'');
  if(animeParadiseId)this.onLog('AnimeParadise identity fast path · reusing its provider-specific ID · skipping catalogue search.');
  var q=new URLSearchParams({title:this.selected.title,providerId:animeParadiseId||'',anilistId:String(this.selected.id||''),malId:String(this.selected.malId||''),ep:String(this.episode),type:'sub'});
  var data=await this.requestJson('/provider/animeparadise?'+q.toString(),'AnimeParadise provider',35000);
  if(!this.current(sequence))return {stale:true};
  if(!data.found||!data.available)throw providerAvailabilityError(data.message||'AnimeParadise has no playable episode.','episode_unavailable');
  return this.publishSources(this.normalizeSources(data,'AnimeParadise','https://animeparadise.moe/'),'AnimeParadise',sequence);
};
StreamOrchestrator.prototype.providerOrder=['MegaPlay','Xanime','AnimeDunya','AnimeGG','AniZone','AnimeParadise','MegaVid'];
StreamOrchestrator.prototype.getAutomaticProviderAttempt=function(provider){
  var eligible=this.providerOrder.filter(function(name){
    return this.automaticFallbackExcludedProviders.indexOf(name)===-1&&this.supportsProviderMode(name,this.mode);
  },this);
  var index=eligible.indexOf(provider);
  return index===-1?'':(index+1)+'/'+eligible.length;
};
StreamOrchestrator.prototype.resolveNextProvider=function(reason){
  if(this.providerResolutionPromise)return this.providerResolutionPromise;
  var self=this;
  var operation=(async function(){
    var seq=++self.sequence,failures=[];
    self.onLog('Provider policy · AnimeGG, AniZone, and AnimeParadise are parked from automatic fallback; direct Lab testing remains available.');
    while(self.providerCursor<self.providerOrder.length-1){
      var candidates=self.providerOrder.map(function(name,index){return {provider:name,index:index};}).filter(function(item){
        return item.index>self.providerCursor&&self.automaticFallbackExcludedProviders.indexOf(item.provider)===-1;
      });
      if(!candidates.length)break;
      if(self.providerHealth){
        var healthChoice=self.providerHealth.nextAvailable(candidates.map(function(item){return item.provider;}),0);
        if(!healthChoice||healthChoice.remainingMs>0){
          if(healthChoice){
            self.onLog('Provider health · all remaining providers cooling down · next '+healthChoice.provider+' in '+Math.ceil(healthChoice.remainingMs/1000)+'s.');
            failures.push(healthChoice.provider+': provider cooling down');
          }
          break;
        }
        self.providerCursor=self.providerOrder.indexOf(healthChoice.provider);
        var healthState=self.providerHealth.get(healthChoice.provider);
        if(healthState.status==='half-open')self.onLog('Provider health · half-open retry · '+healthChoice.provider+'.');
      }else self.providerCursor=candidates[0].index;
      if(!self.current(seq))return {stale:true};
      var provider=self.providerOrder[self.providerCursor],result;
      self.activeProvider=provider;
      if(!self.supportsProviderMode(provider,self.mode)){
        self.onLog('Provider capability · '+provider+' skipped · '+self.mode.toUpperCase()+' is unsupported.');
        failures.push(provider+': '+self.mode.toUpperCase()+' unsupported');
        continue;
      }
      try{
        if(provider==='MegaPlay')result=await self.resolveMegaPlay(seq,reason);
        else if(provider==='MegaVid')result=await self.resolveMegaVid(seq,reason);
        else if(provider==='Xanime')result=await self.resolveXanime(seq,reason);
        else if(provider==='AnimeDunya')result=await self.resolveAnimeDunya(seq,reason);
        else if(provider==='AnimeGG')result=await self.resolveAnimeGG(seq,reason);
        else if(provider==='AniZone')result=await self.resolveAniZone(seq,reason);
        else result=await self.resolveAnimeParadise(seq,reason);
        if(result&&result.stale)return result;
        self.reportProviderSuccess(provider,'resolution');
        return result;
      }catch(error){
        if(!self.current(seq))return {stale:true};
        if(self.providerHealth&&!error.providerNeutral){
          self.reportProviderFailure(provider,error.stage||'resolution',error);
        }else if(error.providerNeutral){
          self.onLog('Provider health · '+provider+' unchanged · '+(error.code==='episode_unavailable'?'episode unavailable; not counted as an outage.':'identity prerequisite failed outside the provider.'));
        }
        failures.push(provider+': '+error.message);
        if(self.restoringSession){
          var savedRoute=provider===self.restoringProvider;
          self.onLog((savedRoute?'Saved provider route unavailable':'Session recovery provider unavailable')+' · '+provider+' · '+error.message);
          var nextProvider=self.providerOrder[self.providerCursor+1];
          if(nextProvider)self.onLog('Session recovery · trying next provider · '+nextProvider+'.');
        }else{
          self.onLog(provider+' unavailable · '+error.message);
        }
      }
    }
    if(!self.current(seq))return {stale:true};
    var error=new Error('All configured providers failed · '+failures.join(' · '));
    self.onState('All providers exhausted. No playable source was found.','bad');
    self.onLog('Provider chain exhausted · MegaPlay → Xanime → AnimeDunya → MegaVid (unreliable providers parked).');
    self.onError(error);
    return {error:error,failures:failures};
  })().finally(function(){
    if(self.providerResolutionPromise===operation)self.providerResolutionPromise=null;
  });
  this.providerResolutionPromise=operation;
  return operation;
};
// Shared one-call playback path used by consumer interfaces.
StreamOrchestrator.prototype.play=async function(query,options){
  options=options||{};
  var title=String(query||'').trim();
  if(!isUsableTitle(title)){
    var invalid=new Error('Enter an anime title before starting playback.');
    this.onState(invalid.message,'bad');this.onError(invalid);
    return {error:invalid,needsSelection:false,results:[]};
  }
  if(options.mode)this.setMode(options.mode);
  if(options.episode!=null){var episode=Number(options.episode);if(Number.isFinite(episode)&&episode>0)this.episode=Math.floor(episode);}
  if(options.season!=null){var season=Number(options.season);if(Number.isFinite(season)&&season>0)this.season=Math.floor(season);}
  this.onState('Discovering title identity · preparing automatic playback…','');
  var discovery=await this.search(title,{provider:options.provider||'All',autoSelect:true,exactTitleMatch:!!options.exactTitleMatch,waitForAll:false});
  if(discovery&&discovery.error)return {error:discovery.error,discovery:discovery,results:discovery.results||[],needsSelection:false};
  if(discovery&&discovery.cancelled)return {stale:true,discovery:discovery,results:discovery.results||[]};
  if(!this.selected&&discovery&&discovery.selected)this.selected=discovery.selected;
  // Explicit quick-title requests may auto-select only a normalized exact title
  // match. Ordinary search keeps its ambiguity confirmation behavior.
  if(!this.selected&&options.exactTitleMatch&&discovery&&Array.isArray(discovery.results)){
    var requestedTitle=normalize(title);
    var exactMatches=discovery.results.filter(function(item){
      return normalize(item&&item.title)===requestedTitle;
    });
    if(exactMatches.length===1){
      this.select(exactMatches[0]);
      this.rememberIdentity(title,exactMatches[0]);
      this.onLog('Exact title identity selected · '+this.selected.title+' · requested quick title match.');
    }
  }
  if(!this.selected){
    this.onState('Title identity needs confirmation · choose the correct match to continue.','');
    return {needsSelection:true,discovery:discovery,results:discovery&&discovery.results||[]};
  }
  this.onLog('Automatic playback pipeline · title identity selected · '+this.selected.title+' · starting shared provider resolution.');
  var resolution=await this.resolve({reason:'automatic title-to-playback pipeline'});
  return {stale:!!(resolution&&resolution.stale),error:resolution&&resolution.error||null,selected:this.selected,discovery:discovery,resolution:resolution,provider:resolution&&resolution.provider||null,sources:resolution&&resolution.sources||[]};
};
StreamOrchestrator.prototype.resolve=async function(options){
  options=options||{};
  if(!this.selected)throw new Error('Search and select a valid anime title before resolving an episode.');
  this.applyProviderConfiguration();
  if(this.providerResolutionPromise)return this.providerResolutionPromise;
  this.providerCursor=-1;
  this.onState('Resolving '+this.mode.toUpperCase()+' · episode '+this.episode+'…','');
  return this.resolveNextProvider('initial provider resolution');
};
StreamOrchestrator.prototype.resolveAlternate=function(){
  if(!this.selected)throw new Error('Select a valid anime title before trying alternate providers.');
  this.applyProviderConfiguration();
  return this.resolveNextProvider('manual alternate provider requested');
};
StreamOrchestrator.prototype.resolveProvider=function(providerName,reason){
  if(!this.selected)throw new Error('Select a valid anime title before choosing a provider.');
  this.applyProviderConfiguration();
  var provider=this.providerOrder.find(function(name){return name.toLowerCase()===String(providerName||'').toLowerCase();});
  if(!provider)throw new Error('Unknown playback provider: '+providerName);
  if(!this.supportsProviderMode(provider,this.mode))throw new Error(provider+' does not support '+this.mode.toUpperCase()+'.');
  this.cancel();
  var self=this,sequence=++this.sequence;
  this.activeProvider=provider;
  this.providerCursor=this.providerOrder.indexOf(provider);
  this.onState('Trying '+provider+' directly · '+this.mode.toUpperCase()+' episode '+this.episode+'…','');
  this.onLog('Manual provider selection · '+provider+' · automatic provider sequence bypassed.');
  var resolver=provider==='MegaPlay'?this.resolveMegaPlay:
    provider==='MegaVid'?this.resolveMegaVid:
    provider==='Xanime'?this.resolveXanime:
    provider==='AnimeDunya'?this.resolveAnimeDunya:
    provider==='AnimeGG'?this.resolveAnimeGG:
    provider==='AniZone'?this.resolveAniZone:this.resolveAnimeParadise;
  var operation=Promise.resolve().then(function(){return resolver.call(self,sequence,reason||'manual provider selection');})
    .then(function(result){
      if(result&&!result.error&&!result.stale)self.reportProviderSuccess(provider,'resolution');
      return result;
    })
    .catch(function(error){
      if(!self.current(sequence))return {stale:true};
      if(!error.providerNeutral)self.reportProviderFailure(provider,error.stage||'resolution',error);
      self.onState(provider+' lookup failed · '+error.message,'bad');
      self.onLog('Manual provider failed · '+provider+' · '+error.message);
      self.onError(error);
      return {error:error,provider:provider};
    }).finally(function(){if(self.providerResolutionPromise===operation)self.providerResolutionPromise=null;});
  this.providerResolutionPromise=operation;
  return operation;
};
StreamOrchestrator.prototype.retryLookup=function(){
  var provider=this.activeProvider||this.providerOrder[Math.max(0,this.providerCursor)]||this.providerOrder[0];
  this.onLog('Retry lookup requested · retrying '+provider+' immediately; no wait for the remaining provider sequence.');
  return this.resolveProvider(provider,'manual retry');
};
StreamOrchestrator.prototype.cancel=function(){this.sequence++;this.providerResolutionPromise=null;};
root.YozoraStreamOrchestrator=StreamOrchestrator;
})(typeof window!=='undefined'?window:this);
