(function(root){
'use strict';
var RUNTIME_VERSION='0.1.4';
var HOST_CONTRACT_VERSION=1;
var instances=typeof WeakMap==='function'?new WeakMap():null;
var sessionSequence=0;
function text(value){return String(value==null?'':value);}
function finite(value,fallback){var n=Number(value);return isFinite(n)&&n>=0?n:fallback;}
function safeText(value){
  return text(value).replace(/https?:\/\/[^\s]+/gi,'[upstream URL]')
    .replace(/([?&][^=\s]+)=([^&\s]*)/g,'$1=[REDACTED]')
    .replace(/\b(token|key|signature|sig|auth|authorization|cookie)=([^&\s]+)/gi,'$1=[REDACTED]')
    .slice(0,240);
}
function makeSessionId(){
  sessionSequence++;
  var random='';
  try{if(root.crypto&&typeof root.crypto.randomUUID==='function')random=root.crypto.randomUUID();}catch(ignore){}
  return 'yzwr-'+(random||Date.now().toString(36)+'-'+sessionSequence.toString(36));
}
function validateContext(context){
  if(!context||typeof context!=='object')throw new Error('Yozora Watch Runtime requires a context object.');
  if(Number(context.contractVersion)!==HOST_CONTRACT_VERSION)throw new Error('Unsupported host contract version. Expected '+HOST_CONTRACT_VERSION+'.');
  var media=context.media||{};
  var title=text(media.title).trim(),seriesId=text(media.seriesId).trim(),episodeId=text(media.episodeId).trim();
  if(!title)throw new Error('Host context requires media.title.');
  if(!seriesId)throw new Error('Host context requires media.seriesId.');
  if(!episodeId)throw new Error('Host context requires media.episodeId.');
  var playback=context.playback||{};
  var resumeAt=finite(playback.resumeAt,0);
  var mode=playback.mode==='dub'?'dub':'sub';
  var identities=media.identities&&typeof media.identities==='object'?media.identities:{};
  return {
    contractVersion:HOST_CONTRACT_VERSION,
    media:{
      title:title,seriesId:seriesId,episodeId:episodeId,
      season:finite(media.season,null),episode:finite(media.episode,1),
      episodeTitle:text(media.episodeTitle||''),poster:text(media.poster||''),
      identities:{
        anilistId:media.identities&&identities.anilistId!=null?text(identities.anilistId):null,
        malId:media.identities&&identities.malId!=null?text(identities.malId):null,
        tmdbId:media.identities&&identities.tmdbId!=null?text(identities.tmdbId):null
      }
    },
    playback:{resumeAt:resumeAt,mode:mode}
  };
}
function sameEpisode(a,b){return !!a&&!!b&&a.media.seriesId===b.media.seriesId&&a.media.episodeId===b.media.episodeId;}
function Runtime(options){
  options=options||{};
  this.options=options;
  this.target=options.target||null;
  this.context=validateContext(options.context);
  this.workerBase=text(options.workerBase||options.engine&&options.engine.workerBase).replace(/\/$/,'');
  if(!this.workerBase)throw new Error('Yozora Watch Runtime requires Yozora-owned workerBase configuration.');
  this.proxyBase=text(options.proxyBase||this.workerBase+'/proxy/stream');
  this.onEvent=typeof options.onEvent==='function'?options.onEvent:function(){};
  this.sessionId=makeSessionId();
  this.generation=0;
  this.destroyed=false;
  this.mounted=false;
  this.stream=null;
  this.playback=null;
  this.results=[];
  this.selected=null;
  this.lastProgressAt=0;
  this.lastProgressPosition=-1;
  this.video=null;
  this._listeners=[];
  this._pagehideHandler=null;
  this.ui=null;
  this.releaseInfo=null;
}
Runtime.prototype.getRuntimeInfo=function(){
  return {runtimeVersion:RUNTIME_VERSION,hostContractVersion:HOST_CONTRACT_VERSION,engineCompatibility:{min:'0.6.0',maxExclusive:'1.0.0'},releaseInfo:this.releaseInfo,sessionId:this.sessionId,mounted:this.mounted,destroyed:this.destroyed};
};
Runtime.prototype.setReleaseInfo=function(info){
  info=info||{};
  this.releaseInfo={
    version:text(info.version||RUNTIME_VERSION),
    channel:text(info.channel||'direct'),
    engineVersion:text(info.engineVersion||''),
    hostContract:{min:finite(info.hostContract&&info.hostContract.min,HOST_CONTRACT_VERSION),max:finite(info.hostContract&&info.hostContract.max,HOST_CONTRACT_VERSION)},
    engineCompatibility:{min:text(info.engineCompatibility&&info.engineCompatibility.min||'0.6.0'),maxExclusive:text(info.engineCompatibility&&info.engineCompatibility.maxExclusive||'1.0.0')},
    fallbackUsed:!!info.fallbackUsed,
    loaderVersion:text(info.loaderVersion||'')
  };
  if(this.ui&&typeof this.ui.setReleaseInfo==='function')this.ui.setReleaseInfo(this.releaseInfo);
  return this.getRuntimeInfo();
};
Runtime.prototype.emit=function(type,data,generation){
  if(this.destroyed||generation!=null&&generation!==this.generation)return null;
  var event={
    type:type,eventVersion:1,sessionId:this.sessionId,
    media:{seriesId:this.context.media.seriesId,episodeId:this.context.media.episodeId},
    occurredAt:new Date().toISOString(),data:data||{}
  };
  try{this.onEvent(event);}catch(ignore){}
  return event;
};
Runtime.prototype.emitError=function(error,generation,stage){
  var message=safeText(error&&error.message||error||'Unknown error');
  this.emit('runtime.error',{stage:stage||'runtime',message:message},generation);
  if(this.ui)this.ui.setError(message);
};
Runtime.prototype._listen=function(target,name,handler){
  if(!target||typeof target.addEventListener!=='function')return;
  target.addEventListener(name,handler);
  this._listeners.push({target:target,name:name,handler:handler});
};
Runtime.prototype._clearListeners=function(){
  this._listeners.forEach(function(item){try{item.target.removeEventListener(item.name,item.handler);}catch(ignore){}});
  this._listeners=[];
};
Runtime.prototype._progress=function(checkpoint,generation){
  if(generation!==this.generation||this.destroyed||!this.video)return;
  var position=finite(this.video.currentTime,0),duration=finite(this.video.duration,0),now=Date.now();
  if(!checkpoint&&(now-this.lastProgressAt<5000||Math.abs(position-this.lastProgressPosition)<0.25))return;
  if(checkpoint&&Math.abs(position-this.lastProgressPosition)<0.05&&this.lastProgressAt&&now-this.lastProgressAt<1000)return;
  this.lastProgressAt=now;this.lastProgressPosition=position;
  this.emit('playback.progress',{position:position,duration:duration,checkpoint:!!checkpoint},generation);
};
Runtime.prototype._bindVideo=function(video,generation){
  this._clearListeners();this.video=video||null;
  if(!this.video)return;
  var self=this;
  this._listen(this.video,'timeupdate',function(){self._progress(false,generation);});
  this._listen(this.video,'pause',function(){self._progress(true,generation);});
  this._listen(this.video,'ended',function(){self._progress(true,generation);self.emit('playback.ended',{position:finite(self.video&&self.video.currentTime,0),duration:finite(self.video&&self.video.duration,0)},generation);});
  this._listen(this.video,'error',function(){self.emit('diagnostic.summary',{category:'media',code:'video-element-error'},generation);});
  if(root&&typeof root.addEventListener==='function'){
    this._pagehideHandler=function(){self._progress(true,generation);};
    this._listen(root,'pagehide',this._pagehideHandler);
  }
};
Runtime.prototype._newPlayback=function(generation){
  var self=this,Playback=root.YozoraPlayback;
  if(typeof Playback!=='function')throw new Error('YozoraPlayback must be loaded before YozoraWatchRuntime.');
  var supplied=this.options.playbackOptions||{};
  var playbackOptions={};
  Object.keys(supplied).forEach(function(key){playbackOptions[key]=supplied[key];});
  playbackOptions.proxyBase=this.proxyBase;
  playbackOptions.onEvent=function(type,detail){
    if(generation!==self.generation||self.destroyed)return;
    detail=detail||{};
    if(type==='playback-started'){
      self.emit('playback.started',{provider:text(detail.source&&detail.source.provider||''),position:finite(detail.currentTime,0)},generation);
    }else if(type==='session-resume-applied'){
      self.emit('playback.resume-applied',{position:finite(detail.position,0),target:finite(detail.position,0),sessionId:text(detail.sessionId||'')},generation);
    }else if(type==='session-resume-deferred'){
      self.emit('diagnostic.summary',{category:'resume',code:'resume-deferred',target:finite(detail.position,0),message:safeText(detail.message||'')},generation);
    }else if(type==='session-storage-error'){
      self.emit('diagnostic.summary',{category:'resume',code:'session-storage-error',operation:text(detail.operation||'')},generation);
    }else if(type==='resume-applied'){
      self.emit('playback.resume-applied',{position:finite(detail.actual,0),target:finite(detail.target,0)},generation);
    }else if(type==='resume-failed'){
      self.emit('diagnostic.summary',{category:'resume',code:'resume-failed',target:finite(detail.target,0),position:finite(detail.actual,0)},generation);
    }else if(type==='source-failover'){
      self.emit('diagnostic.summary',{category:'source',code:'source-failover',provider:text(detail.provider||''),attempt:finite(detail.candidateIndex,0)},generation);
    }else if(type==='failover-exhausted'){
      self.emit('diagnostic.summary',{category:'source',code:'failover-exhausted'},generation);
    }else if(type==='recovery'){
      self.emit('diagnostic.summary',{category:'playback',code:'recovery',method:text(detail.method||'')},generation);
    }else if(type==='media-request-failed'){
      self.emit('diagnostic.summary',{category:'delivery',code:'media-request-failed',status:finite(detail.status,null),provider:text(detail.provider||'')},generation);
    }else if(type==='subtitle-selection-error'||type==='ui-control-error'){
      self.emit('diagnostic.summary',{category:'player-control',code:type},generation);
    }
  };
  playbackOptions.onState=function(message,kind){
    if(generation===self.generation){self.emit('runtime.status',{message:safeText(message),kind:text(kind)},generation);if(self.ui)self.ui.setStatus(safeText(message),text(kind));}
  };
  this.playback=new Playback(playbackOptions);
  this.playback.mount(this.ui&&this.ui.playerTarget||this.target);
  this._bindVideo(this.playback.getVideo(),generation);
};
Runtime.prototype._newStream=function(generation){
  var self=this,Stream=root.YozoraStreamOrchestrator;
  if(typeof Stream!=='function')throw new Error('YozoraStreamOrchestrator must be loaded before YozoraWatchRuntime.');
  var engine=this.options.engine||{},streamOptions={};
  Object.keys(engine).forEach(function(key){streamOptions[key]=engine[key];});
  streamOptions.workerBase=this.workerBase;
  streamOptions.proxyBase=this.proxyBase;
  streamOptions.season=this.context.media.season||1;
  streamOptions.episode=this.context.media.episode||1;
  streamOptions.mode=this.context.playback.mode;
  streamOptions.resumeAt=this.context.playback.resumeAt;
  streamOptions.onResults=function(items,query){
    if(generation!==self.generation)return;
    self.results=Array.isArray(items)?items.slice():[];
    if(self.ui)self.ui.renderResults(self.getDiscoveryResults());
    if(typeof self.options.onDiscovery==='function')try{self.options.onDiscovery(self.getDiscoveryResults(),text(query));}catch(ignore){}
  };
  streamOptions.onSelected=function(item){
    if(generation!==self.generation)return;
    self.selected=item||null;
  };
  streamOptions.onSources=function(sources,meta){
    if(generation!==self.generation||self.destroyed)return;
    try{
      self.playback.load(sources,{fallbackStartTime:finite(meta&&meta.resumeAt,self.context.playback.resumeAt),sessionId:text(meta&&meta.sessionId||'')});
      self.emit('playback.source-ready',{provider:text(meta&&meta.provider||''),sourceCount:Array.isArray(sources)?sources.length:0,mode:text(meta&&meta.mode||self.context.playback.mode)},generation);
    }catch(error){self.emitError(error,generation,'source-load');}
  };
  streamOptions.onState=function(message,kind){
    if(generation===self.generation){self.emit('runtime.status',{message:safeText(message),kind:text(kind)},generation);if(self.ui)self.ui.setStatus(safeText(message),text(kind));}
  };
  streamOptions.onLog=function(message){
    if(generation===self.generation&&typeof self.options.onDiagnostic==='function'){
      try{self.options.onDiagnostic({message:safeText(message)});}catch(ignore){}
    }
  };
  streamOptions.onError=function(error){self.emitError(error,generation,'provider-resolution');};
  streamOptions.onResponse=function(response){
    if(generation===self.generation&&typeof self.options.onDiagnostic==='function'){
      try{self.options.onDiagnostic({kind:'provider-response',label:safeText(response&&response.label),status:finite(response&&response.status,null),elapsedMs:finite(response&&response.elapsedMs,null)});}catch(ignore){}
    }
  };
  this.stream=new Stream(streamOptions);
};
Runtime.prototype._initialize=function(){
  var generation=++this.generation;
  if(!this.ui&&root.YozoraWatchUI){this.ui=new root.YozoraWatchUI(this,this.options.uiOptions||{});this.ui.mount(this.target);}
  else if(this.ui)this.ui.updateContext(this.context);
  this._newPlayback(generation);
  this._newStream(generation);
  this.mounted=true;
  this.emit('runtime.ready',{runtimeVersion:RUNTIME_VERSION,hostContractVersion:HOST_CONTRACT_VERSION},generation);
  if(this.ui){this.ui.refreshProviders();this.ui.setStatus('Ready','good');if(this.options.autoSearch!==false)this.ui.search();}
  return this;
};
Runtime.prototype.search=async function(query,options){
  if(this.destroyed||!this.stream)throw new Error('Yozora Watch Runtime is not mounted.');
  var generation=this.generation,result=await this.stream.search(query,options||{});
  if(generation!==this.generation||this.destroyed)return {stale:true,count:0,results:[]};
  return {query:text(result&&result.query||query),count:this.results.length,results:this.getDiscoveryResults(),partial:!!(result&&result.partial),cached:!!(result&&result.cached)};
};
Runtime.prototype.getProviderOptions=function(){
  return this.stream&&Array.isArray(this.stream.providerOrder)?this.stream.providerOrder.slice():[];
};
Runtime.prototype.retryLookup=function(){
  if(this.destroyed||!this.stream)throw new Error('Yozora Watch Runtime is not mounted.');
  return this.stream.retryLookup();
};
Runtime.prototype.getDiscoveryResults=function(){
  return this.results.map(function(item,index){
    return {index:index,title:text(item.title),provider:text(item.provider||''),year:item.year==null?null:item.year,format:text(item.format||item.type||''),score:finite(item.score,0)};
  });
};
Runtime.prototype.selectResult=function(index){
  if(this.destroyed||!this.stream)throw new Error('Yozora Watch Runtime is not mounted.');
  var item=this.results[Number(index)];
  if(!item)throw new Error('The selected discovery result is no longer available.');
  this.stream.select(item);
  this.selected=item;
  if(this.ui)this.ui.setStatus('Matched '+text(item.title)+' · ready to resolve episode.','good');
  this.emit('discovery.selected',{title:text(item.title),provider:text(item.provider||'')});
  return {title:text(item.title),provider:text(item.provider||'')};
};
Runtime.prototype.play=async function(query,options){
  if(this.destroyed||!this.stream)throw new Error('Yozora Watch Runtime is not mounted.');
  var generation=this.generation;
  this.selected=null;
  var result=await this.stream.play(query||this.context.media.title,options||{});
  if(generation!==this.generation||this.destroyed)return {stale:true};
  if(result&&result.selected){
    this.selected=result.selected;
    this.emit('discovery.selected',{title:text(result.selected.title),provider:text(result.selected.provider||'')},generation);
  }
  if(result&&result.needsSelection){
    this.emit('discovery.selection-required',{query:text(query||this.context.media.title),count:Array.isArray(result.results)?result.results.length:0},generation);
  }
  if(result&&result.error)this.emitError(result.error,generation,'automatic-playback');
  var resolution=result&&result.resolution;
  return {
    stale:!!(result&&result.stale),
    needsSelection:!!(result&&result.needsSelection),
    title:text(result&&result.selected&&result.selected.title||''),
    provider:text(result&&result.provider||resolution&&resolution.provider||''),
    sourceCount:Array.isArray(result&&result.sources)?result.sources.length:Array.isArray(resolution&&resolution.sources)?resolution.sources.length:0,
    results:this.getDiscoveryResults(),
    error:result&&result.error?safeText(result.error.message):null
  };
};
Runtime.prototype.resolve=function(){
  if(this.destroyed||!this.stream)throw new Error('Yozora Watch Runtime is not mounted.');
  var generation=this.generation,self=this;
  return this.stream.resolve().then(function(result){
    if(generation!==self.generation||self.destroyed)return {stale:true};
    if(result&&result.error)self.emitError(result.error,generation,'provider-resolution');
    return {stale:!!(result&&result.stale),provider:text(result&&result.provider||self.stream.activeProvider||''),sourceCount:Array.isArray(result&&result.sources)?result.sources.length:0};
  }).catch(function(error){self.emitError(error,generation,'provider-resolution');throw error;});
};
Runtime.prototype.setMode=function(mode){
  if(this.destroyed||!this.stream)throw new Error('Yozora Watch Runtime is not mounted.');
  this.context.playback.mode=mode==='dub'?'dub':'sub';
  this.stream.setMode(this.context.playback.mode);
  this.emit('runtime.mode-changed',{mode:this.context.playback.mode});
  if(this.ui)this.ui.renderMode();
  return this.context.playback.mode;
};
Runtime.prototype.resolveNextProvider=function(){
  if(this.destroyed||!this.stream)throw new Error('Yozora Watch Runtime is not mounted.');
  var generation=this.generation,self=this;
  return this.stream.resolveAlternate().then(function(result){
    if(generation!==self.generation||self.destroyed)return {stale:true};
    return {stale:!!(result&&result.stale),provider:text(result&&result.provider||self.stream.activeProvider||''),sourceCount:Array.isArray(result&&result.sources)?result.sources.length:0};
  }).catch(function(error){self.emitError(error,generation,'provider-resolution');throw error;});
};
Runtime.prototype.resolveProvider=function(provider){
  if(this.destroyed||!this.stream)throw new Error('Yozora Watch Runtime is not mounted.');
  var generation=this.generation,self=this;
  return this.stream.resolveProvider(provider,'runtime provider selection').then(function(result){
    if(generation!==self.generation||self.destroyed)return {stale:true};
    return {stale:!!(result&&result.stale),provider:text(result&&result.provider||provider),sourceCount:Array.isArray(result&&result.sources)?result.sources.length:0};
  }).catch(function(error){self.emitError(error,generation,'provider-resolution');throw error;});
};
Runtime.prototype.requestEpisodeNavigation=function(direction){
  var delta=Number(direction)<0?-1:1;
  this.emit('episode.navigation-requested',{direction:delta,fromEpisodeId:this.context.media.episodeId,episode:this.context.media.episode||null});
};
Runtime.prototype.setQuality=function(value){if(!this.playback)throw new Error('Yozora Watch Runtime is not mounted.');this.playback.setQuality(value);};
Runtime.prototype.setAudioTrack=function(value){if(!this.playback)throw new Error('Yozora Watch Runtime is not mounted.');this.playback.setAudioTrack(value);};
Runtime.prototype.setSubtitleTrack=function(value){if(!this.playback)throw new Error('Yozora Watch Runtime is not mounted.');this.playback.setSubtitleTrack(value);};
Runtime.prototype.recover=function(){if(!this.playback)throw new Error('Yozora Watch Runtime is not mounted.');this.playback.recover();};
Runtime.prototype.reload=function(){if(!this.playback)throw new Error('Yozora Watch Runtime is not mounted.');this.playback.reload();};
Runtime.prototype.updateContext=function(nextContext){
  if(this.destroyed)throw new Error('Cannot update a destroyed Yozora Watch Runtime.');
  var next=validateContext(nextContext),same=sameEpisode(this.context,next);
  if(same){
    this.context=next;
    this.stream.episode=next.media.episode||1;
    this.stream.resumeAt=next.playback.resumeAt;
    if(this.stream.mode!==next.playback.mode)this.stream.setMode(next.playback.mode);
    if(this.ui)this.ui.updateContext(next);
    return this;
  }
  // Preserve the selected catalogue identity across episode changes. The selected
  // result already contains the provider IDs/path needed for resolution, so repeating
  // six-source title discovery for every episode is unnecessary.
  var previousSelected=this.selected,oldStream=this.stream,oldPlayback=this.playback;
  this.generation++;
  if(oldStream&&typeof oldStream.cancel==='function')oldStream.cancel();
  this._clearListeners();this.video=null;
  if(oldPlayback)oldPlayback.destroy();
  this.stream=null;this.playback=null;this.results=[];this.selected=null;
  this.context=next;
  if(this.ui)this.ui.updateContext(next);
  this.lastProgressAt=0;this.lastProgressPosition=-1;
  this._initialize();
  if(previousSelected&&previousSelected.title&&this.stream){
    this.selected=this.stream.select(previousSelected);
    this.results=[this.selected];
    if(this.ui){
      this.ui.renderResults(this.getDiscoveryResults());
      this.ui.setStatus('Restored '+text(this.selected.title)+' · resolving the new episode.','good');
    }
  }
  return this;
};
Runtime.prototype.destroy=function(){
  if(this.destroyed)return;
  this.generation++;
  var stream=this.stream,playback=this.playback;
  this.destroyed=true;this.mounted=false;
  if(stream&&typeof stream.cancel==='function')try{stream.cancel();}catch(ignore){}
  this._clearListeners();
  if(playback)try{playback.destroy();}catch(ignore2){}
  if(this.ui)try{this.ui.destroy();}catch(ignore3){}
  this.ui=null;
  this.stream=null;this.playback=null;this.video=null;this.results=[];this.selected=null;
  if(instances&&this.target&&instances.get(this.target)===this)instances.delete(this.target);
};
Runtime.mount=async function(options){
  options=options||{};
  var target=options.target;
  if(typeof target==='string'){
    if(!root.document||typeof root.document.querySelector!=='function')throw new Error('A browser document is required to resolve the Runtime target.');
    target=root.document.querySelector(target);
  }
  if(!target||typeof target.appendChild!=='function')throw new Error('YozoraWatchRuntime.mount requires a valid target element.');
  if(instances){
    var existing=instances.get(target);
    if(existing&&!existing.destroyed){existing.updateContext(options.context);return existing;}
  }
  var configured={};Object.keys(options).forEach(function(key){configured[key]=options[key];});configured.target=target;
  var runtime=new Runtime(configured);
  try{runtime._initialize();}catch(error){runtime.destroy();throw error;}
  if(instances)instances.set(target,runtime);
  return runtime;
};
root.YozoraWatchRuntime=Runtime;
})(typeof window!=='undefined'?window:this);
