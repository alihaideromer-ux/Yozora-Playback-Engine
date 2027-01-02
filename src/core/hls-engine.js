(function(){
'use strict';
function YozoraHLSPlayer(options){
  options=options||{};
  this.video=options.video;
  this.Hls=window.Hls||null;
  this.proxyBase=options.proxyBase||'';
  this.onEvent=options.onEvent||function(){};
  this.onState=options.onState||function(){};
  this.onLevels=options.onLevels||function(){};
  this.onTracks=options.onTracks||function(){};
  this.instance=null;this.sequence=0;this.directMediaHandlers=[];this.mediaFailureHandledSeq=0;this.watchdog=null;this.url='';this.source=null;this.candidates=[];this.candidateIndex=0;this.externalTrackElements=[];this.externalTrackEntries=[];this.generatedTextTracks=[];this.pendingExternalTrackKey='';this.nativeMediaHandlers=[];this.nativeLastDiagnosticAt=0;this.nativeStallTimer=null;this.nativeStallStartedAt=0;this.nativeStallReported=false;this.nativeHasPlayed=false;
}
YozoraHLSPlayer.prototype.emit=function(type,detail){this.onEvent(type,detail||{});};
YozoraHLSPlayer.prototype.getHlsConfig=function(source){
  var config={lowLatencyMode:false,enableWorker:true,maxBufferLength:20,maxMaxBufferLength:45,backBufferLength:15};
  if(source&&source.playbackProfile==='megaplay-reference'){
    delete config.maxBufferLength;
    config.capLevelToPlayerSize=true;
  }
  return config;
};
YozoraHLSPlayer.prototype.state=function(value,kind){this.onState(value,kind||'');};
YozoraHLSPlayer.prototype.nativeSnapshot=function(eventName){
  var video=this.video,ranges=[],time=Number((video.currentTime||0).toFixed(2));
  try{for(var i=0;i<video.buffered.length;i++)ranges.push({start:Number(video.buffered.start(i).toFixed(2)),end:Number(video.buffered.end(i).toFixed(2))});}catch(e){}
  var ahead=0,bufferedEnd=null;
  for(var j=0;j<ranges.length;j++){
    if(time>=ranges[j].start-0.15&&time<=ranges[j].end+0.15){ahead=Math.max(0,Number((ranges[j].end-time).toFixed(2)));bufferedEnd=ranges[j].end;break;}
    if(ranges[j].start>time){bufferedEnd=ranges[j].end;break;}
  }
  var mediaError=video.error;
  return {event:eventName,currentTime:time,duration:isFinite(video.duration)?Number(video.duration.toFixed(2)):null,readyState:video.readyState,networkState:video.networkState,paused:!!video.paused,seeking:!!video.seeking,buffered:ranges,bufferedEnd:bufferedEnd,bufferAheadSeconds:ahead,error:mediaError?{code:mediaError.code,message:mediaError.message||''}:null};
};
YozoraHLSPlayer.prototype.resolveUrl=function(source){
  var url=typeof source==='string'?source:source.url;
  var proxy=(source&&source.proxyBase)||this.proxyBase;
  if(!proxy)return url;
  var join=proxy.indexOf('?')===-1?'?':'&';
  return proxy+join+'url='+encodeURIComponent(url)+((source&&source.referer)?'&referer='+encodeURIComponent(source.referer):'');
};
YozoraHLSPlayer.prototype.stopWatchdog=function(){if(this.watchdog){clearTimeout(this.watchdog);this.watchdog=null;}};
YozoraHLSPlayer.prototype.clearExternalTracks=function(){
  this.externalTrackElements.forEach(function(element){try{element.remove();}catch(e){}});
  this.externalTrackElements=[];
  (this.generatedTextTracks||[]).forEach(function(track){try{track.mode='disabled';while(track.cues&&track.cues.length)track.removeCue(track.cues[0]);}catch(e){}});
  this.generatedTextTracks=[];
  this.externalTrackEntries=[];
};
YozoraHLSPlayer.prototype.parseVttTime=function(value){
  var parts=String(value||'').trim().replace(',', '.').split(':');
  if(parts.length<2||parts.length>3)return NaN;
  var seconds=Number(parts.pop()),minutes=Number(parts.pop()),hours=parts.length?Number(parts.pop()):0;
  return hours*3600+minutes*60+seconds;
};
YozoraHLSPlayer.prototype.parseVttCues=function(text){
  text=String(text||'').replace(/^\uFEFF/,'').replace(/\r/g,'');
  if(!/^WEBVTT(?:\s|$)/.test(text))throw new Error('Subtitle response is not a WebVTT document.');
  var blocks=text.split(/\n{2,}/),cues=[];
  blocks.forEach(function(block){
    var lines=block.split('\n'),timingIndex=-1;
    for(var i=0;i<lines.length;i++){if(lines[i].indexOf('-->')!==-1){timingIndex=i;break;}}
    if(timingIndex<0)return;
    var match=lines[timingIndex].match(/(\d{2,}:\d{2}:\d{2}[.,]\d{3}|\d{2}:\d{2}[.,]\d{3})\s+-->\s+(\d{2,}:\d{2}:\d{2}[.,]\d{3}|\d{2}:\d{2}[.,]\d{3})/);
    if(!match)return;
    var start=this.parseVttTime(match[1]),end=this.parseVttTime(match[2]);
    var payload=lines.slice(timingIndex+1).join('\n').trim();
    if(isFinite(start)&&isFinite(end)&&end>start&&payload)cues.push({start:start,end:end,text:payload});
  },this);
  return cues;
};
YozoraHLSPlayer.prototype.prepareExternalTracks=function(source,sequence){
  this.clearExternalTracks();
  var self=this,items=source&&Array.isArray(source.subtitles)?source.subtitles:[];
  items.slice(0,12).forEach(function(item,index){
    var raw=typeof item==='string'?item:item&&item.url;
    if(!raw||!/^https?:\/\//i.test(raw))return;
    var entry={key:'external:'+index,index:index,name:String(item.lang||item.label||('External subtitle '+(index+1))).slice(0,60),lang:String(item.srclang||item.languageCode||'und').slice(0,20),url:raw,proxyUrl:self.resolveUrl({url:raw,proxyBase:source.proxyBase,referer:source.referer}),textTrack:null,loaded:false};
    self.externalTrackEntries.push(entry);
  });
  this.pendingExternalTrackKey='';
  this.externalTracksStartedSequence=0;
};
YozoraHLSPlayer.prototype.loadExternalTracks=function(sequence){
  if(sequence!==this.sequence||this.externalTracksStartedSequence===sequence)return;
  this.externalTracksStartedSequence=sequence;
  var self=this;
  this.externalTrackEntries.forEach(function(entry){
    if(typeof fetch!=='function'){self.emit('external-subtitle-error',{label:entry.name,url:entry.proxyUrl,message:'Fetch API unavailable'});return;}
    fetch(entry.proxyUrl).then(function(response){
      if(sequence!==self.sequence)return null;
      if(!response.ok)throw new Error('Subtitle HTTP '+response.status);
      var type=response.headers.get('content-type')||'';
      return response.text().then(function(body){return {body:body,type:type,status:response.status};});
    }).then(function(result){
      if(sequence!==self.sequence||!result)return;
      var cues=self.parseVttCues(result.body);
      if(!cues.length)throw new Error('WebVTT response contains no usable cues.');
      if(typeof self.video.addTextTrack!=='function'||typeof window.VTTCue!=='function')throw new Error('Browser TextTrack/VTTCue API unavailable.');
      var track=self.video.addTextTrack('subtitles',entry.name,entry.lang);
      track.mode='disabled';
      cues.forEach(function(cue){track.addCue(new window.VTTCue(cue.start,cue.end,cue.text));});
      entry.textTrack=track;entry.loaded=true;
      self.generatedTextTracks.push(track);
      if(self.pendingExternalTrackKey===entry.key)track.mode='showing';
      self.emit('external-subtitle-loaded',{label:entry.name,url:entry.url,status:result.status,contentType:result.type,cueCount:cues.length});
    }).catch(function(error){
      if(sequence===self.sequence)self.emit('external-subtitle-error',{label:entry.name,url:entry.proxyUrl,message:error.message||String(error)});
    });
  });
};
YozoraHLSPlayer.prototype.destroy=function(){
  this.stopWatchdog();
  (this.directMediaHandlers||[]).forEach(function(item){try{this.video.removeEventListener(item.type,item.handler);}catch(e){}},this);
  this.directMediaHandlers=[];
  (this.nativeMediaHandlers||[]).forEach(function(item){try{item.video.removeEventListener(item.type,item.handler);}catch(e){}});
  this.nativeMediaHandlers=[];this.nativeLastDiagnosticAt=0;
  if(this.nativeStallTimer){clearTimeout(this.nativeStallTimer);this.nativeStallTimer=null;}
  this.nativeStallStartedAt=0;this.nativeStallReported=false;this.nativeHasPlayed=false;
  this.clearExternalTracks();
  if(this.instance){try{this.instance.destroy();}catch(e){}this.instance=null;}
  this.video.pause();this.video.removeAttribute('src');this.video.load();
};
YozoraHLSPlayer.prototype.loadCandidates=function(sources,options){this.candidates=(sources||[]).slice();this.candidateIndex=0;if(this.candidates.length)this.load(this.candidates[0],options,true);};
YozoraHLSPlayer.prototype.tryNextCandidate=function(reason){
 var failed=this.source||this.candidates[this.candidateIndex]||null;
 this.emit('source-failed',{source:failed,sourceIndex:this.candidateIndex,total:this.candidates.length,reason:reason||'playback-error'});
 if(this.candidateIndex+1>=this.candidates.length){this.emit('failover-exhausted',{attempted:this.candidateIndex+1,reason:reason||'playback-error',currentTime:Number(this.video&&this.video.currentTime)||0});return false;}
 this.candidateIndex++;var next=this.candidates[this.candidateIndex];
 this.emit('source-failover',{index:this.candidateIndex+1,total:this.candidates.length,provider:next.provider||'source',server:next.server||'',quality:next.quality||''});
 this.load(next,{startTime:0},true);return true;
};
YozoraHLSPlayer.prototype.load=function(source,options,keepCandidates){
  options=options||{};
  if(!keepCandidates){this.candidates=source?[source]:[];this.candidateIndex=0;}
  var self=this,seq=++this.sequence,loadStartedAt=Date.now();
  var raw=typeof source==='string'?source:source.url;
  if(!raw||!/^https?:\/\//i.test(raw)){this.state('Invalid HTTP(S) stream URL','bad');return;}
  this.destroy();this.source=source;this.url=raw;this.prepareExternalTracks(source,seq);
  var url=this.resolveUrl(source),resume=Number(options.startTime)||0;
  this.state('Loading source');this.emit('source-loading',{url:raw,proxied:url!==raw,playbackUrl:url});
  this.watchdog=setTimeout(function(){
    if(seq!==self.sequence)return;
    if(self.video.readyState<2){
      var detail={url:raw,readyState:self.video.readyState,networkState:self.video.networkState};
      self.emit('watchdog',detail);
      if(!self.tryNextCandidate('watchdog-timeout'))self.state('No playable media after 15 seconds','bad');
    }
  },15000);
  function ready(){
    if(seq!==self.sequence)return;
    if(resume>0){try{self.video.currentTime=resume;}catch(e){}}
    var p=self.video.play();
    // Start optional external subtitle downloads only after the manifest is ready
    // and playback has been requested, so they cannot compete with startup media.
    self.loadExternalTracks(seq);
    if(p&&p.then)p.then(function(){self.state('Playing','good');}).catch(function(){self.state('Ready — press play','good');});
  }
  // Direct MP4 files are progressive media, not HLS manifests. Bypass hls.js
  // and assign the proxied URL directly to the video element.
  var directType=String(source&&source.type||'').toLowerCase();
  var directPath='';
  try{directPath=new URL(raw).pathname.toLowerCase();}catch(e){}
  if(directType==='mp4'||/\.mp4$/i.test(directPath)){
    this.onTracks({audio:[],subtitles:this.externalTrackEntries.map(function(t){return {key:t.key,index:t.index,name:t.name,lang:t.lang,external:true};})});
    this.video.preload='auto';
    var directReadyCalled=false,firstFrameRequested=false;
    var directReady=function(event){
      if(seq!==self.sequence)return;
      self.emit('direct-media-lifecycle',{event:event.type,elapsedMs:Date.now()-loadStartedAt,readyState:self.video.readyState,networkState:self.video.networkState,currentTime:Number(self.video.currentTime)||0});
      if(!directReadyCalled&&(event.type==='loadedmetadata'||event.type==='canplay')){
        directReadyCalled=true;
        self.emit('direct-media-ready',{event:event.type,elapsedMs:Date.now()-loadStartedAt,readyState:self.video.readyState});
        ready();
      }
      if(event.type==='playing'&&!firstFrameRequested){
        firstFrameRequested=true;
        if(typeof self.video.requestVideoFrameCallback==='function'){
          self.video.requestVideoFrameCallback(function(now,metadata){
            if(seq!==self.sequence)return;
            self.emit('direct-media-first-frame',{elapsedMs:Date.now()-loadStartedAt,mediaTime:metadata&&typeof metadata.mediaTime==='number'?metadata.mediaTime:null,presentedFrames:metadata&&metadata.presentedFrames!=null?metadata.presentedFrames:null});
          });
        }else{
          self.emit('direct-media-first-frame-unavailable',{reason:'requestVideoFrameCallback is not supported by this browser',elapsedMs:Date.now()-loadStartedAt});
        }
      }
    };
    var directError=function(){
      if(seq!==self.sequence)return;
      var mediaError=self.video.error;
      var detail={code:mediaError&&mediaError.code||0,message:mediaError&&mediaError.message||'Direct media failed to load',url:raw,elapsedMs:Date.now()-loadStartedAt,readyState:self.video.readyState,networkState:self.video.networkState};
      self.emit('direct-media-error',detail);
      self.state('Direct MP4 failed to load'+(detail.code?' · media error '+detail.code:''),'bad');
      if(!self.tryNextCandidate('direct-mp4-error'))self.state('All direct MP4 sources failed','bad');
    };
    this.directMediaHandlers=[
      {type:'loadedmetadata',handler:directReady},
      {type:'loadeddata',handler:directReady},
      {type:'canplay',handler:directReady},
      {type:'playing',handler:directReady},
      {type:'waiting',handler:directReady},
      {type:'stalled',handler:directReady},
      {type:'progress',handler:directReady},
      {type:'error',handler:directError}
    ];
    this.directMediaHandlers.forEach(function(item){self.video.addEventListener(item.type,item.handler);});
    this.video.src=url;
    this.video.load();
    this.emit('direct-media-source-assigned',{elapsedMs:Date.now()-loadStartedAt,url:url,type:'mp4'});
    this.emit('engine',{name:'native progressive MP4'});
    return;
  }
  // Prefer hls.js where available. Some Android browsers report native HLS capability
  // but cannot actually decode a proxied M3U8, resulting in MEDIA_ERR_SRC_NOT_SUPPORTED (4).
  if(!this.Hls)this.Hls=window.Hls||null;
  if(this.Hls&&this.Hls.isSupported()){
    var Hls=this.Hls;
    var hlsConfig=this.getHlsConfig(source),networkRecoveryAttempts=0,mediaRecoveryAttempts=0;
    var hls=new Hls(hlsConfig);
    this.emit('hls-config',{profile:source&&source.playbackProfile||'default',config:hlsConfig});
    this.instance=hls;
    hls.on(Hls.Events.MEDIA_ATTACHED,function(){self.emit('media-attached',{});});
    hls.on(Hls.Events.MANIFEST_LOADING,function(event,data){self.emit('manifest-loading',{url:data.url});});
    function publishTracks(reason){
      if(seq!==self.sequence)return;
      var audio=(hls.audioTracks||[]).map(function(t,i){return {index:i,name:t.name||t.lang||('Audio '+(i+1)),lang:t.lang||''};});
      var subtitles=(hls.subtitleTracks||[]).map(function(t,i){return {key:'hls:'+i,index:i,name:t.name||t.lang||('Subtitle '+(i+1)),lang:t.lang||''};});
      self.externalTrackEntries.forEach(function(t){subtitles.push({key:t.key,index:t.index,name:t.name,lang:t.lang,external:true});});
      self.onTracks({audio:audio,subtitles:subtitles});
      self.emit('tracks-updated',{reason:reason,audio:audio.length,subtitles:subtitles.length});
    }
    hls.on(Hls.Events.AUDIO_TRACKS_UPDATED,function(){publishTracks('audio-tracks-updated');});
    hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED,function(){publishTracks('subtitle-tracks-updated');});
    hls.on(Hls.Events.AUDIO_TRACK_SWITCHED,function(event,data){self.emit('audio-track-switched',{id:data.id});});
    hls.on(Hls.Events.SUBTITLE_TRACK_SWITCH,function(event,data){
      self.emit('subtitle-track-switched',{id:data.id,name:(hls.subtitleTracks[data.id]||{}).name||'',lang:(hls.subtitleTracks[data.id]||{}).lang||''});
    });
    if(Hls.Events.SUBTITLE_TRACK_LOADED){
      hls.on(Hls.Events.SUBTITLE_TRACK_LOADED,function(event,data){
        self.emit('subtitle-track-loaded',{id:data.id,details:data.details||null});
      });
    }
    hls.on(Hls.Events.MANIFEST_PARSED,function(event,data){
      if(seq!==self.sequence)return;
      var manifestLevels=(data.levels||[]).map(function(level,index){return {index:index,height:level.height||0,bitrate:level.bitrate||0};});
      self.onLevels(manifestLevels);
      self.emit('manifest-parsed',{levels:manifestLevels.length,availableLevels:manifestLevels});
      publishTracks('manifest-parsed');
      ready();
    });
    hls.on(Hls.Events.LEVEL_SWITCHED,function(event,data){
      if(seq!==self.sequence)return;
      var level=hls.levels[data.level];self.emit('level-switched',{index:data.level,height:level&&level.height||0});
    });
    hls.on(Hls.Events.ERROR,function(event,data){
      if(seq!==self.sequence)return;
      var frag=data.frag||null;
      var videoState=self.video?self.nativeSnapshot('hls-error'):null;
      var hlsError=data.error||null;
      var errorMessage=hlsError&&hlsError.message?hlsError.message:(typeof hlsError==='string'?hlsError:'');
      self.emit('hls-error',{
        type:data.type,details:data.details,fatal:!!data.fatal,response:data.response||null,
        url:data.url||null,
        frag:frag?{url:frag.url||null,sn:frag.sn==null?null:frag.sn,level:frag.level==null?null:frag.level,type:frag.type||null,start:frag.start==null?null:frag.start,duration:frag.duration==null?null:frag.duration}:null,
        reason:data.reason||null,errorMessage:errorMessage,
        parent:data.parent||null,event:data.event||null,sourceBufferName:data.sourceBufferName||null,
        mimeType:data.mimeType||null,bufferLen:data.bufferLen==null?null:data.bufferLen,
        bufferInfo:data.bufferInfo||data.buffer||null,appendError:data.appendError||null,
        errorAction:data.errorAction||null,video:videoState
      });
      var response=data.response||{},httpCode=Number(response.code)||Number(response.status)||0;
      var deniedFragment=data.type===Hls.ErrorTypes.NETWORK_ERROR&&
        /fragLoadError/.test(data.details||'')&&(httpCode===400||httpCode===403);
      if(deniedFragment){
        if(self.mediaFailureHandledSeq===seq)return;
        self.mediaFailureHandledSeq=seq;
        var deniedUrl=data.url||response.url||(frag&&frag.url)||'';
        var deniedHost='';
        try{deniedHost=new URL(deniedUrl||url).host;}catch(e){}
        var deniedMessage='Media fragment denied · HTTP '+httpCode+(deniedHost?' · '+deniedHost:'');
        self.emit('media-request-failed',{details:data.details,status:httpCode,url:deniedUrl||url,
          fragment:frag?{url:frag.url||null,type:frag.type||null,sn:frag.sn==null?null:frag.sn}:null,
          accessDenied:true});
        self.state(deniedMessage,'bad');
        if(!self.tryNextCandidate('fragment-http-'+httpCode)){
          self.emit('media-access-denied',{status:httpCode,url:deniedUrl||url,details:data.details,
            fragment:frag?{url:frag.url||null,type:frag.type||null,sn:frag.sn==null?null:frag.sn}:null});
        }
        return;
      }
      if(!data.fatal)return;
      self.state('Recovering from '+(data.details||data.type),'bad');
      if(data.type===Hls.ErrorTypes.NETWORK_ERROR){
        var response=data.response||{},failedUrl=data.url||response.url||'';
        var code=Number(response.code)||Number(response.status)||0,host='';
        try{host=new URL(failedUrl||url).host;}catch(e){}
        var retryableMegaPlayNetwork=code===0||code===408||code===429||code>=500;
        if(source&&source.playbackProfile==='megaplay-reference'&&retryableMegaPlayNetwork&&networkRecoveryAttempts<2){
          networkRecoveryAttempts++;
          hls.startLoad();
          self.emit('recovery',{method:'network-restart',attempt:networkRecoveryAttempts,status:code});
          self.state('Retrying MegaPlay network request','');
          return;
        }
        var manifestFailure=/manifestLoadError|levelLoadError/.test(data.details||'');
        if(manifestFailure&&(code>=400||code===0)){
          var message='Manifest failed'+(code?' · HTTP '+code:'')+(host?' · '+host:'');
          self.state(message,'bad');
          self.emit('manifest-failed',{details:data.details,status:code,url:failedUrl||url,response:response});
          if(code===400){
            var proxyRoot=(self.source&&self.source.proxyBase)||self.proxyBase||'';
            try{
              var inspectUrl=new URL('/proxy/inspect',new URL(proxyRoot).origin);
              inspectUrl.searchParams.set('url',raw);
              fetch(inspectUrl.toString()).then(function(r){return r.json();}).then(function(info){
                if(seq!==self.sequence)return;
                var diagnostic=info.valid?'Proxy accepts host · '+info.host:'Proxy rejected host · '+(info.host||'unknown')+' · '+(info.reason||'validation failed');
                self.state(diagnostic,'bad');self.emit('proxy-inspection',info);
              }).catch(function(error){if(seq===self.sequence)self.emit('proxy-inspection',{error:error.message});});
            }catch(error){self.emit('proxy-inspection',{error:'Invalid proxy base URL'});}
          }
          if(!self.tryNextCandidate(data.details||'manifest-error'))self.state(message,'bad');
        }else{
          var mediaMessage='Media request failed'+(code?' · HTTP '+code:'')+(host?' · '+host:'');
          self.emit('media-request-failed',{details:data.details,status:code,url:failedUrl||url,fragment:frag?{url:frag.url||null,type:frag.type||null,sn:frag.sn==null?null:frag.sn}:null});
          if(!self.tryNextCandidate(data.details||'media-network-error'))self.state(mediaMessage,'bad');
        }
      }
      else if(data.type===Hls.ErrorTypes.MEDIA_ERROR){
        mediaRecoveryAttempts++;
        if(mediaRecoveryAttempts<=1){hls.recoverMediaError();self.emit('recovery',{method:'media-recovery',attempt:mediaRecoveryAttempts});}
        else{self.emit('media-recovery-exhausted',{attempts:mediaRecoveryAttempts});if(!self.tryNextCandidate(data.details||'media-recovery-exhausted'))self.state('All sources failed after media recovery','bad');}
      }
      else{self.state('Fatal HLS error — trying next source','bad');self.emit('fatal',{type:data.type,details:data.details,response:data.response||null});if(!self.tryNextCandidate(data.details||data.type))self.state('All sources failed','bad');}
    });
    hls.loadSource(url);hls.attachMedia(this.video);
    this.emit('engine',{name:'hls.js '+(Hls.version||'')});
    return;
  }
  // Native HLS is the fallback for Safari/iOS when hls.js/MSE is unavailable.
  if(this.video.canPlayType('application/vnd.apple.mpegurl')){
    this.onTracks({audio:[],subtitles:this.externalTrackEntries.map(function(t){return {key:t.key,index:t.index,name:t.name,lang:t.lang,external:true};})});
    this.video.src=url;
    // Native HLS hides fragment requests from JavaScript; report media lifecycle and buffer progress.
    ['loadedmetadata','loadeddata','canplay','playing','waiting','stalled','suspend','progress','timeupdate','error','emptied'].forEach(function(type){
      var handler=function(){
        if(seq!==self.sequence)return;
        var now=Date.now(),current=Number(self.video.currentTime)||0;
        if(type==='playing')self.nativeHasPlayed=true;
        if(type==='error'){
          var nativeError=self.video.error;
          self.emit('native-media-error',{code:nativeError&&nativeError.code||0,message:nativeError&&nativeError.message||''});
          if(!self.tryNextCandidate('native-media-error'))self.state('Native media source failed','bad');
          return;
        }
        if((type==='waiting'||type==='stalled')&&(self.nativeHasPlayed||current>0)&&!self.nativeStallStartedAt){
          self.nativeStallStartedAt=now;self.nativeStallReported=false;
          self.emit('native-stall-start',self.nativeSnapshot(type));
          self.nativeStallTimer=setTimeout(function(){
            if(seq!==self.sequence||!self.nativeStallStartedAt||self.nativeStallReported)return;
            self.nativeStallReported=true;
            var sustained=self.nativeSnapshot('sustained-stall');
            sustained.stallDurationMs=Date.now()-self.nativeStallStartedAt;
            self.emit('native-stall-sustained',sustained);
          },8000);
        }
        if((type==='playing'||type==='timeupdate'||type==='progress')&&self.nativeStallStartedAt){
          var stallDuration=now-self.nativeStallStartedAt;
          if(self.nativeStallTimer){clearTimeout(self.nativeStallTimer);self.nativeStallTimer=null;}
          self.nativeStallStartedAt=0;
          self.emit('native-stall-recovered',{event:type,stallDurationMs:stallDuration,sustained:self.nativeStallReported,buffer:self.nativeSnapshot(type)});
          self.nativeStallReported=false;
        }
        if((type==='timeupdate'||type==='progress')&&now-self.nativeLastDiagnosticAt<4000)return;
        if(type==='timeupdate'||type==='progress')self.nativeLastDiagnosticAt=now;
        self.emit('native-media',self.nativeSnapshot(type));
      };
      self.video.addEventListener(type,handler);
      self.nativeMediaHandlers.push({video:self.video,type:type,handler:handler});
    });
    this.video.addEventListener('loadedmetadata',function onMeta(){self.video.removeEventListener('loadedmetadata',onMeta);ready();},{once:true});
    this.emit('engine',{name:'Native HLS fallback'});
    return;
  }
  this.state('HLS is not supported in this browser','bad');this.emit('unsupported',{hlsJsSupported:false,nativeHls:this.video.canPlayType('application/vnd.apple.mpegurl')});
};
YozoraHLSPlayer.prototype.setQuality=function(level){
  var sourceMatch=typeof level==='string'?level.match(/^source:(\d+)$/):null;
  if(sourceMatch){
    var index=Number(sourceMatch[1]);
    if(!Array.isArray(this.candidates)||!this.candidates[index]||index===this.candidateIndex)return;
    var position=Number(this.video&&this.video.currentTime)||0;
    this.candidateIndex=index;
    this.load(this.candidates[index],{startTime:position},true);
    this.emit('source-quality-selected',{index:index,quality:this.candidates[index].quality||'',position:position});
    return;
  }
  if(this.instance)this.instance.currentLevel=Number(level);
};
YozoraHLSPlayer.prototype.setAudioTrack=function(index){if(this.instance)this.instance.audioTrack=Number(index);};
YozoraHLSPlayer.prototype.setSubtitleTrack=function(value){
  var key=String(value==null?'-1':value);
  this.externalTrackElements.forEach(function(element){try{element.track.mode='disabled';}catch(e){}});
  if(key==='-1'||key==='off'||key===''){
    this.pendingExternalTrackKey='';
    if(this.instance){
      this.instance.subtitleTrack=-1;
      this.instance.subtitleDisplay=false;
    }
    this.emit('subtitle-selection',{key:key,kind:'off',confirmed:true});
    return;
  }
  if(key.indexOf('external:')===0){
    this.pendingExternalTrackKey=key;
    if(this.instance){
      this.instance.subtitleTrack=-1;
      this.instance.subtitleDisplay=false;
    }
    var externalIndex=Number(key.split(':')[1]);
    var entry=this.externalTrackEntries.find(function(track){return track.index===externalIndex;});
    if(entry&&entry.textTrack&&entry.loaded){
      entry.textTrack.mode='showing';
      this.emit('subtitle-selection',{key:key,label:entry.name,kind:'external',confirmed:true,cueCount:entry.textTrack.cues?entry.textTrack.cues.length:0});
    }else if(entry){
      this.emit('subtitle-selection-error',{key:key,reason:'External subtitle is still loading or failed to parse.'});
    }else{
      this.emit('subtitle-selection-error',{key:key,reason:'External subtitle track was not found.'});
    }
    return;
  }
  var trackIndex=key.indexOf('hls:')===0?Number(key.split(':')[1]):Number(key);
  if(!Number.isInteger(trackIndex)||trackIndex<0){
    this.emit('subtitle-selection-error',{key:key,reason:'Invalid subtitle track selection.'});
    return;
  }
  if(this.instance){
    var available=this.instance.subtitleTracks||[];
    if(available.length&&trackIndex>=available.length){
      this.emit('subtitle-selection-error',{key:key,reason:'Subtitle track '+trackIndex+' is not present in the current HLS manifest.'});
      return;
    }
    this.instance.subtitleTrack=trackIndex;
    this.instance.subtitleDisplay=true;
    this.emit('subtitle-selection',{key:key,trackIndex:trackIndex,kind:'hls',confirmed:false});
  }else{
    this.emit('subtitle-selection-error',{key:key,reason:'HLS subtitle tracks are unavailable in the current playback engine.'});
  }
};
YozoraHLSPlayer.prototype.recover=function(){
  if(this.instance){this.instance.stopLoad();this.instance.startLoad();this.instance.recoverMediaError();this.emit('manual-recovery',{});}
  else if(this.source)this.load(this.source,{startTime:this.video.currentTime||0},true);
};
YozoraHLSPlayer.prototype.reload=function(){if(this.source)this.load(this.source,{startTime:this.video.currentTime||0},true);};
YozoraHLSPlayer.prototype.destroyAll=function(){this.sequence++;this.destroy();};
window.YozoraHLSPlayer=YozoraHLSPlayer;
})();