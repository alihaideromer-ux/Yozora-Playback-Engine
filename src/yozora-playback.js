(function(root){
'use strict';
function YozoraPlayback(options){
  this.options=options||{};
  this.container=null;this.video=null;this.engine=null;this.root=null;this.screen=null;
  this.statusNode=null;this.art=null;this.mounted=false;this.lastPlaybackStartedSequence=null;
  this.skipButton=null;this.skipSequence=null;this.skipApplied={};this.skipTimeline=null;this._skipTimeHandler=null;this._skipClickHandler=null;this._skipReadyHandler=null;
  this.sessionKey=String(this.options.sessionKey||'yozora_player_session_v1');
  this.sessionId=String(this.options.sessionId||'');
  this.sessionTtlMs=Math.max(60000,Number(this.options.sessionTtlMs)||30*24*60*60*1000);
  this.sessionStorage=this.options.storage||(root&&root.localStorage?root.localStorage:null);
  this._resumeTarget=0;this._resumeApplied=true;this._lastSessionSavedAt=0;
}
YozoraPlayback.prototype.emit=function(type,detail){
  var callback=this.options.onEvent;
  if(typeof callback==='function')callback(type,detail||{});
};
YozoraPlayback.prototype.emitPlaybackStarted=function(){
  var sequence=this.engine&&this.engine.sequence;
  if(sequence===this.lastPlaybackStartedSequence)return false;
  this.lastPlaybackStartedSequence=sequence;
  this.emit('playback-started',{currentSrc:this.video&&this.video.currentSrc||'',currentTime:this.video&&Number(this.video.currentTime)||0,source:this.engine&&this.engine.source||null,sourceIndex:this.engine&&this.engine.candidateIndex||0});
  return true;
};
YozoraPlayback.prototype.setStatus=function(message,kind){
  if(this.statusNode){this.statusNode.textContent=message||'';this.statusNode.setAttribute('data-state',kind||'');}
  if(typeof this.options.onState==='function')this.options.onState(message||'',kind||'');
};
YozoraPlayback.prototype.makeSelector=function(items,defaultValue){
  return (items||[]).map(function(item){
    return {value:item[0],html:item[1],default:String(item[0])===String(defaultValue)};
  });
};
YozoraPlayback.prototype.normalizeSkipInterval=function(value){
  if(!value)return null;
  var start,end;
  if(Array.isArray(value)){start=value[0];end=value[1];}
  else if(typeof value==='object'){
    start=value.start!=null?value.start:(value.from!=null?value.from:(value.startTime!=null?value.startTime:(value.start_time!=null?value.start_time:value.startSeconds)));
    end=value.end!=null?value.end:(value.to!=null?value.to:(value.endTime!=null?value.endTime:(value.end_time!=null?value.end_time:value.endSeconds)));
  }
  function time(input){
    if(typeof input==='string'&&/^\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(input.trim())){
      var parts=input.trim().split(':').map(Number);
      return parts.length===2?parts[0]*60+parts[1]:parts[0]*3600+parts[1]*60+parts[2];
    }
    return Number(input);
  }
  var a=time(start),b=time(end);
  return isFinite(a)&&isFinite(b)&&a>=0&&b>a?{start:a,end:b}:null;
};
YozoraPlayback.prototype.getSkipInterval=function(kind,source){
  source=source||(this.engine&&this.engine.source)||{};
  var direct=this.normalizeSkipInterval(source[kind]);
  if(direct)return direct;
  var keys=['skip_data','skipData','skip','skipTimes'];
  for(var i=0;i<keys.length;i++){
    var data=source[keys[i]];
    var nested=this.normalizeSkipInterval(data&&typeof data==='object'?data[kind]:null);
    if(nested)return nested;
  }
  return null;
};
YozoraPlayback.prototype.findSkipTimelineTrack=function(){
  if(!this.art)return null;
  var template=this.art.template||{};
  // Prefer the inner progress track: template.$progress can be the taller control wrapper,
  // which places timing markers underneath the visible seek line.
  var selectors=['.art-control-progress .art-progress','.art-progress'];
  for(var i=0;i<selectors.length;i++){
    var node=null;
    if(this.screen&&this.screen.querySelector)node=this.screen.querySelector(selectors[i]);
    if(!node&&this.art.query)node=this.art.query(selectors[i]);
    if(node&&node.getBoundingClientRect&&node.getBoundingClientRect().width>0)return node;
  }
  var direct=[template.$progressBar,template.$controls&&template.$controls.querySelector&&template.$controls.querySelector('.art-progress'),template.$progress,template.$controls];
  for(var d=0;d<direct.length;d++){
    var candidate=direct[d];
    if(candidate&&candidate.getBoundingClientRect&&candidate.getBoundingClientRect().width>0)return candidate;
  }
  if(this.screen&&this.screen.querySelector){
    var control=this.screen.querySelector('.art-control-progress');
    if(control&&control.getBoundingClientRect&&control.getBoundingClientRect().width>0)return control;
  }
  return null;
};
YozoraPlayback.prototype.refreshSkipTimeline=function(){
  if(!this.art||!this.video)return false;
  var duration=Number(this.video.duration)||0,track=this.findSkipTimelineTrack();
  if(!track||!duration||!isFinite(duration))return false;
  // Draw against the full progress-control host, but calculate the marker's Y
  // coordinate from the visible seek line's measured center. This keeps it on
  // the line even when ArtPlayer's control wrapper is taller than the track.
  var host=null;
  if(this.screen&&this.screen.querySelector)host=this.screen.querySelector('.art-control-progress');
  if(!host)host=track.parentNode||track;
  if(this.skipTimeline&&this.skipTimeline.parentNode!==host){this.skipTimeline.parentNode&&this.skipTimeline.parentNode.removeChild(this.skipTimeline);this.skipTimeline=null;}
  var trackRect=track.getBoundingClientRect(),hostRect=host.getBoundingClientRect();
  if(!trackRect||!hostRect||!trackRect.width||!hostRect.width)return false;
  if(!this.skipTimeline){
    this.skipTimeline=document.createElement('div');
    this.skipTimeline.className='yozora-playback__timeline-markers';
    this.skipTimeline.setAttribute('aria-hidden','true');
    host.appendChild(this.skipTimeline);
  }
  var lineCenter=(Number(trackRect.top)||0)+(Number(trackRect.height)||0)/2-(Number(hostRect.top)||0);
  var self=this,html=[];
  ['intro','outro'].forEach(function(kind){
    var interval=self.getSkipInterval(kind);
    if(!interval)return;
    var start=Math.max(0,Math.min(100,interval.start/duration*100));
    var end=Math.max(0,Math.min(100,interval.end/duration*100));
    if(end<=start)return;
    html.push('<span class="yozora-playback__timeline-marker yozora-playback__timeline-marker--'+kind+'" data-kind="'+kind+'" title="'+(kind==='intro'?'Intro':'Outro')+'" style="left:'+start+'%;width:'+(end-start)+'%;top:'+lineCenter+'px"></span>');
  });
  this.skipTimeline.innerHTML=html.join('');
  return true;
};
YozoraPlayback.prototype.refreshSkipControls=function(reset){
  if(!this.skipButton||!this.video)return;
  var sequence=this.engine&&this.engine.sequence||0;
  if(reset||sequence!==this.skipSequence){this.skipSequence=sequence;this.skipApplied={};}
  this.refreshSkipTimeline();
  var current=Number(this.video.currentTime)||0,active=null,self=this;
  ['intro','outro'].some(function(kind){
    var interval=self.getSkipInterval(kind);
    if(interval&&!self.skipApplied[kind]&&current>=interval.start&&current<interval.end){
      active={kind:kind,interval:interval};return true;
    }
    return false;
  });
  if(!active){this.skipButton.hidden=true;this.skipButton.removeAttribute('data-kind');return;}
  this.skipButton.hidden=false;
  this.skipButton.setAttribute('data-kind',active.kind);
  this.skipButton.textContent=active.kind==='intro'?'Skip Intro':'Skip Outro';
  this.skipButton.setAttribute('aria-label',this.skipButton.textContent);
};
YozoraPlayback.prototype.applySkip=function(){
  if(!this.video||!this.skipButton)return false;
  var kind=this.skipButton.getAttribute('data-kind'),interval=kind&&this.getSkipInterval(kind);
  if(!interval)return false;
  try{
    this.video.currentTime=interval.end;
    if(Math.abs(Number(this.video.currentTime)-interval.end)>1.25){
      this.emit('skip-error',{kind:kind,reason:'seek-not-applied',target:interval.end});
      return false;
    }
  }catch(error){this.emit('skip-error',{kind:kind,message:error.message});return false;}
  this.skipApplied[kind]=true;
  this.skipButton.hidden=true;
  this.emit('skip-applied',{kind:kind,start:interval.start,end:interval.end,currentTime:Number(this.video.currentTime)||interval.end,source:this.engine&&this.engine.source||null});
  return true;
};
YozoraPlayback.prototype.makeArtControls=function(){
  var self=this;
  return [
    {name:'yozora-quality',index:10,position:'right',html:'Quality',tooltip:'Streaming quality',
      selector:[{value:-1,html:'Auto',default:true}],
      onSelect:function(item){self.setQuality(item.value);return 'Quality';}},
    {name:'yozora-audio',index:11,position:'right',html:'Audio',tooltip:'Audio track',
      selector:[{value:-1,html:'Default',default:true}],
      onSelect:function(item){self.setAudioTrack(Number(item.value));return 'Audio';}},
    {name:'yozora-subtitles',index:12,position:'right',html:'Subtitles',tooltip:'Subtitle track',
      selector:[{value:'-1',html:'Off',default:true}],
      onSelect:function(item){self.setSubtitleTrack(item.value);return 'Subtitles';}}
  ];
};
YozoraPlayback.prototype.mount=function(target){
  if(this.mounted)return this;
  var container=typeof target==='string'?document.querySelector(target):(target||this.options.container);
  if(!container)throw new Error('YozoraPlayback.mount requires a container element.');
  this.container=container;
  var doc=document,rootNode=doc.createElement('div');rootNode.className='yozora-playback';
  var screen=doc.createElement('div');screen.className='yozora-playback__screen';
  rootNode.appendChild(screen);this.screen=screen;
  var useArt=this.options.ui!==false;
  if(useArt){
    var Artplayer=rootWindow.Artplayer;
    if(typeof Artplayer!=='function')throw new Error('ArtPlayer is the default Yozora UI. Load artplayer.js before yozora-playback.js.');
    if(this.options.video)throw new Error('ArtPlayer owns its video element. Use ui:false when supplying a custom video element.');
    screen.className+=' artplayer-app';
    var controls=this.makeArtControls();
    var supplied=this.options.artplayerOptions||{};
    var artOptions={
      container:screen,url:'',autoplay:false,autoSize:false,setting:true,playbackRate:true,
      pip:true,fullscreen:true,fullscreenWeb:true,mutex:false,playsInline:true,hotkey:true,
      moreVideoAttr:{controls:false,preload:'metadata',playsinline:true},
      controls:controls.concat(Array.isArray(supplied.controls)?supplied.controls:[])
    };
    Object.keys(supplied).forEach(function(key){
      if(key!=='container'&&key!=='url'&&key!=='controls')artOptions[key]=supplied[key];
    });
    this.art=new Artplayer(artOptions);
    this.video=this.art.template&&this.art.template.$video;
    if(!this.video)throw new Error('ArtPlayer initialized without exposing its video element.');
  }else{
    var video=this.options.video||doc.createElement('video');
    video.setAttribute('playsinline','');video.setAttribute('preload','metadata');
    if(!this.options.video)video.className='yozora-playback__video';
    screen.appendChild(video);this.video=video;
  }
  this.statusNode=doc.createElement('div');this.statusNode.className='yozora-playback__status';
  this.statusNode.setAttribute('role','status');rootNode.appendChild(this.statusNode);
  if(this.options.injectStyles!==false)this.injectStyles();
  container.appendChild(rootNode);this.root=rootNode;
  var self=this;
  this.skipButton=doc.createElement('button');this.skipButton.type='button';this.skipButton.className='yozora-playback__skip';this.skipButton.hidden=true;this.skipButton.textContent='Skip Intro';this.skipButton.setAttribute('aria-label','Skip Intro');
  this._skipClickHandler=function(){self.applySkip();};this._skipTimeHandler=function(){self.refreshSkipControls(false);};
  this.skipButton.addEventListener('click',this._skipClickHandler);screen.appendChild(this.skipButton);
  this._playingHandler=function(){self.emitPlaybackStarted();};
  if(this.video&&typeof this.video.addEventListener==='function'){
    this.video.addEventListener('playing',this._playingHandler);
    this.video.addEventListener('timeupdate',this._skipTimeHandler);this.video.addEventListener('seeked',this._skipTimeHandler);this.video.addEventListener('loadedmetadata',this._skipTimeHandler);this.video.addEventListener('durationchange',this._skipTimeHandler);
    this._skipReadyHandler=function(){self.refreshSkipControls(false);};
    if(this.art&&typeof this.art.on==='function')this.art.on('ready',this._skipReadyHandler);
    if(root&&typeof root.setTimeout==='function')root.setTimeout(function(){self.refreshSkipControls(false);},0);
    this._sessionProbeHandler=function(){self.applySavedPosition();};
    this._sessionProgressHandler=function(){self.savePlaybackSession(false);};
    this._sessionPauseHandler=function(){self.savePlaybackSession(true);};
    ['loadedmetadata','durationchange','canplay','playing'].forEach(function(type){self.video.addEventListener(type,self._sessionProbeHandler);});
    self.video.addEventListener('timeupdate',self._sessionProgressHandler);
    self.video.addEventListener('pause',self._sessionPauseHandler);
    this._pageHideHandler=function(){self.savePlaybackSession(true);};
    if(root&&typeof root.addEventListener==='function')root.addEventListener('pagehide',self._pageHideHandler);
    this._sessionEndedHandler=function(){var duration=Number(self.video&&self.video.duration)||0,position=Number(self.video&&self.video.currentTime)||0;if(duration>0&&position/duration>=0.92)self.clearPlaybackSession();else self.savePlaybackSession(true);};
    self.video.addEventListener('ended',this._sessionEndedHandler);
  }
  this.engine=new rootWindow.YozoraHLSPlayer({
    video:this.video,proxyBase:this.options.proxyBase||'',
    onEvent:function(type,detail){if(type==='source-loading'){self.refreshSkipControls(true);if(self.skipButton){self.skipButton.hidden=true;self.skipButton.removeAttribute('data-kind');}}self.emit(type,detail);},
    onState:function(message,kind){self.setStatus(message,kind);},
    onLevels:function(levels){
      var qualityItems=[[-1,'Auto']].concat((levels||[]).map(function(x){return [x.index,x.height?x.height+'p':Math.round((x.bitrate||0)/1000)+' kbps'];}));
       var candidates=self.engine&&Array.isArray(self.engine.candidates)?self.engine.candidates:[];
       var sourceQualities=candidates.map(function(source,index){return {source:source,index:index,label:String(source&&source.quality||'').trim()};}).filter(function(item){return item.label&&item.label.toLowerCase()!=='auto'&&item.label.toLowerCase()!=='unknown';});
       var distinctSourceQualities=sourceQualities.filter(function(item,index,all){return all.findIndex(function(other){return other.label.toLowerCase()===item.label.toLowerCase();})===index;});
       if(distinctSourceQualities.length>1)distinctSourceQualities.forEach(function(item){qualityItems.push(['source:'+item.index,item.label]);});
       self.updateArtControl('yozora-quality',qualityItems,-1);
      if(typeof self.options.onLevels==='function')self.options.onLevels(levels||[]);
    },
    onTracks:function(tracks){
      self.updateArtControl('yozora-audio',[[-1,'Default']].concat((tracks.audio||[]).map(function(x){return [x.index,x.name||x.lang||('Audio '+(x.index+1))];})),-1);
      if(!self.options.hideSubtitleControl)self.updateArtControl('yozora-subtitles',[['-1','Off']].concat((tracks.subtitles||[]).map(function(x){return [x.key||('hls:'+x.index),x.name||x.lang||('Subtitle '+(x.index+1))];})),'-1');
      if(typeof self.options.onTracks==='function')self.options.onTracks(tracks);
    }
  });
  this.mounted=true;
  this.emit('mounted',{video:this.video,container:container,ui:useArt?'artplayer':'custom'});
  return this;
};
YozoraPlayback.prototype.updateArtControl=function(name,items,defaultValue){
  if(!this.art||!this.art.controls||typeof this.art.controls.update!=='function')return;
  var labels={'yozora-quality':'Quality','yozora-audio':'Audio','yozora-subtitles':'Subtitles'};
  var tooltips={'yozora-quality':'Streaming quality','yozora-audio':'Audio track','yozora-subtitles':'Subtitle track'};
  var self=this;
  try{
    this.art.controls.update({
      name:name,position:'right',html:labels[name],tooltip:tooltips[name],
      selector:this.makeSelector(items,defaultValue),
      onSelect:function(item){
        var value=item&&item.value!==undefined?item.value:null;
        if(name==='yozora-quality')self.setQuality(value);
        else if(name==='yozora-audio')self.setAudioTrack(Number(value));
        else if(value!==null)self.setSubtitleTrack(value);
        else self.emit('subtitle-selection-error',{reason:'ArtPlayer did not return the selected subtitle track value.'});
        return labels[name];
      }
    });
  }catch(error){this.emit('ui-control-error',{name:name,message:error.message});}
};
YozoraPlayback.prototype.injectStyles=function(){
  if(document.getElementById('yozora-playback-styles'))return;
  var style=document.createElement('style');style.id='yozora-playback-styles';
  style.textContent='.yozora-playback__timeline-markers{position:absolute;inset:0;z-index:8;pointer-events:none;overflow:hidden}.yozora-playback__timeline-marker{position:absolute;height:4px;min-width:3px;transform:translateY(-50%);opacity:.48;border-radius:999px;box-shadow:none}.yozora-playback__timeline-marker--intro{background:#f0b34a}.yozora-playback__timeline-marker--outro{background:#66c7a5}.art-control-progress{position:relative}.art-progress{position:relative}.yozora-playback__skip{position:absolute;right:5%;bottom:18%;z-index:30;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:10px 16px;background:rgba(20,20,20,.88);color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 12px rgba(0,0,0,.35)}.yozora-playback__skip[hidden]{display:none}.yozora-playback__skip:focus-visible{outline:2px solid #fff;outline-offset:3px}.yozora-playback{width:100%;color:inherit;font:inherit}.yozora-playback__screen{position:relative;width:100%;aspect-ratio:16/9;background:#000;overflow:hidden}.yozora-playback__screen.artplayer-app{width:100%;height:auto;aspect-ratio:16/9;background:#000}.yozora-playback__screen .art-video-player{width:100%;height:100%}.yozora-playback__video{display:block;width:100%;height:100%;object-fit:contain;background:#000}.yozora-playback__status{min-height:20px;margin-top:8px;font-size:12px;opacity:.8}.yozora-playback__status[data-state="bad"]{color:#ef7777}.yozora-playback__status[data-state="good"]{color:#8bcf9a}';
  document.head.appendChild(style);
};
YozoraPlayback.prototype.setSessionId=function(sessionId){this.sessionId=String(sessionId||'');this._resumeTarget=0;this._resumeApplied=true;return this;};
YozoraPlayback.prototype.getSessionStorageKey=function(){return this.sessionId?this.sessionKey+':'+encodeURIComponent(this.sessionId):'';};
YozoraPlayback.prototype.readPlaybackSession=function(){
  var key=this.getSessionStorageKey();
  if(!key||!this.sessionStorage||typeof this.sessionStorage.getItem!=='function')return null;
  try{
    var raw=this.sessionStorage.getItem(key),session=raw?JSON.parse(raw):null;
    if(!session||session.version!==1||session.sessionId!==this.sessionId)return null;
    if(Date.now()-Number(session.savedAt||0)>this.sessionTtlMs)return null;
    var position=Number(session.position)||0,duration=Number(session.duration)||0;
    if(position<=5||duration<=0||position>=duration*0.92)return null;
    return session;
  }catch(error){this.emit('session-storage-error',{operation:'read',message:error.message});return null;}
};
YozoraPlayback.prototype.savePlaybackSession=function(force){
  var key=this.getSessionStorageKey(),video=this.video;
  if(!key||!this.sessionStorage||typeof this.sessionStorage.setItem!=='function'||!video)return false;
  var position=Number(video.currentTime)||0,duration=Number(video.duration)||0,now=Date.now();
  if(position<=5||duration<=0||!isFinite(duration)||position/duration>=0.92)return false;
  if(!force&&now-this._lastSessionSavedAt<5000)return false;
  var session={version:1,sessionId:this.sessionId,position:Math.floor(position),duration:Math.floor(duration),savedAt:now};
  try{this.sessionStorage.setItem(key,JSON.stringify(session));this._lastSessionSavedAt=now;this.emit('session-saved',session);return true;}
  catch(error){this.emit('session-storage-error',{operation:'write',message:error.message});return false;}
};
YozoraPlayback.prototype.clearPlaybackSession=function(){
  var key=this.getSessionStorageKey();
  if(!key||!this.sessionStorage||typeof this.sessionStorage.removeItem!=='function')return false;
  try{this.sessionStorage.removeItem(key);this.emit('session-cleared',{sessionId:this.sessionId});return true;}
  catch(error){this.emit('session-storage-error',{operation:'clear',message:error.message});return false;}
};
YozoraPlayback.prototype.applySavedPosition=function(){
  var video=this.video,target=Number(this._resumeTarget)||0;
  if(this._resumeApplied||target<=0||!video||Number(video.readyState)<1)return false;
  var duration=Number(video.duration)||0;
  if(!isFinite(duration)||duration<=0||target>=duration*0.92)return false;
  try{
    if(video.seekable&&video.seekable.length){
      var seekable=false;
      for(var i=0;i<video.seekable.length;i++)if(target>=video.seekable.start(i)-0.5&&target<=video.seekable.end(i)+0.5){seekable=true;break;}
      if(!seekable)return false;
    }
    video.currentTime=target;this._resumeApplied=true;
    this.emit('session-resume-applied',{sessionId:this.sessionId,position:target,duration:duration});
    return true;
  }catch(error){this.emit('session-resume-deferred',{sessionId:this.sessionId,position:target,message:error.message});return false;}
};
YozoraPlayback.prototype.load=function(source,options){
  if(!this.mounted)throw new Error('Call mount() before load().');
  options=options||{};
  if(options.sessionId!==undefined)this.setSessionId(options.sessionId);
  var explicitStart=Number(options.startTime)||0,fallbackStart=Number(options.fallbackStartTime)||0,saved=this.readPlaybackSession();
  var resume=explicitStart>0?explicitStart:(saved?Number(saved.position)||0:fallbackStart);
  this._resumeTarget=resume;this._resumeApplied=resume<=0;
  var loadOptions=Object.assign({},options,{startTime:resume});
  if(resume>0)this.emit('session-resume-pending',{sessionId:this.sessionId,position:resume,source:explicitStart>0?'explicit':'player-storage'});
  if(Array.isArray(source))this.engine.loadCandidates(source,loadOptions);
  else this.engine.load(source,loadOptions);
  return this;
};
YozoraPlayback.prototype.setQuality=function(level){if(this.engine)this.engine.setQuality(level);return this;};
YozoraPlayback.prototype.setAudioTrack=function(index){if(this.engine)this.engine.setAudioTrack(index);return this;};
YozoraPlayback.prototype.setSubtitleTrack=function(key){if(this.engine)this.engine.setSubtitleTrack(key);return this;};
YozoraPlayback.prototype.recover=function(){if(this.engine)this.engine.recover();return this;};
YozoraPlayback.prototype.reload=function(){if(this.engine)this.engine.reload();return this;};
YozoraPlayback.prototype.getVideo=function(){return this.video;};
YozoraPlayback.prototype.getPlayer=function(){return this.art;};
YozoraPlayback.prototype.destroy=function(){
  if(this.video&&typeof this.video.removeEventListener==='function'){
    if(this._playingHandler)this.video.removeEventListener('playing',this._playingHandler);
    if(this._skipTimeHandler){this.video.removeEventListener('timeupdate',this._skipTimeHandler);this.video.removeEventListener('seeked',this._skipTimeHandler);this.video.removeEventListener('loadedmetadata',this._skipTimeHandler);this.video.removeEventListener('durationchange',this._skipTimeHandler);}
    if(this._sessionProbeHandler)['loadedmetadata','durationchange','canplay','playing'].forEach(function(type){this.video.removeEventListener(type,this._sessionProbeHandler);},this);
    if(this._sessionProgressHandler)this.video.removeEventListener('timeupdate',this._sessionProgressHandler);
    if(this._sessionPauseHandler)this.video.removeEventListener('pause',this._sessionPauseHandler);
    if(this._sessionEndedHandler)this.video.removeEventListener('ended',this._sessionEndedHandler);
    this.savePlaybackSession(true);
  }
  if(this._pageHideHandler&&root&&typeof root.removeEventListener==='function')root.removeEventListener('pagehide',this._pageHideHandler);
  if(this.skipButton&&this._skipClickHandler)this.skipButton.removeEventListener('click',this._skipClickHandler);if(this.skipTimeline&&this.skipTimeline.parentNode)this.skipTimeline.parentNode.removeChild(this.skipTimeline);this.skipTimeline=null;if(this.art&&this._skipReadyHandler&&typeof this.art.off==='function')this.art.off('ready',this._skipReadyHandler);this._skipReadyHandler=null;this._skipTimeHandler=null;this._skipClickHandler=null;this.skipButton=null;this.skipApplied={};
  this._playingHandler=null;this._sessionProbeHandler=null;this._sessionProgressHandler=null;this._sessionPauseHandler=null;this._sessionEndedHandler=null;this._pageHideHandler=null;
  if(this.engine){this.engine.destroyAll();this.engine=null;}
  if(this.art){try{this.art.destroy(false);}catch(error){this.emit('destroy-error',{message:error.message});}this.art=null;}
  if(this.root&&this.root.parentNode)this.root.parentNode.removeChild(this.root);
  this.root=null;this.screen=null;this.video=null;this.statusNode=null;this.container=null;this.mounted=false;
  this.emit('destroyed',{});
};
var rootWindow=typeof window!=='undefined'?window:root;
root.YozoraPlayback=YozoraPlayback;
})(typeof window!=='undefined'?window:this);
