(function(root){
'use strict';
function YozoraPlayback(options){
  this.options=options||{};
  this.container=null;this.video=null;this.engine=null;this.root=null;this.screen=null;
  this.statusNode=null;this.art=null;this.mounted=false;this.lastPlaybackStartedSequence=null;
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
YozoraPlayback.prototype.makeArtControls=function(){
  var self=this;
  return [
    {name:'yozora-quality',index:10,position:'right',html:'Quality',tooltip:'Streaming quality',
      selector:[{value:-1,html:'Auto',default:true}],
      onSelect:function(item){self.setQuality(Number(item.value));return 'Quality';}},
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
  this._playingHandler=function(){self.emitPlaybackStarted();};
  if(this.video&&typeof this.video.addEventListener==='function')this.video.addEventListener('playing',this._playingHandler);
  this.engine=new rootWindow.YozoraHLSPlayer({
    video:this.video,proxyBase:this.options.proxyBase||'',
    onEvent:function(type,detail){self.emit(type,detail);},
    onState:function(message,kind){self.setStatus(message,kind);},
    onLevels:function(levels){
      self.updateArtControl('yozora-quality',[[-1,'Auto']].concat((levels||[]).map(function(x){return [x.index,x.height?x.height+'p':Math.round((x.bitrate||0)/1000)+' kbps'];})),-1);
      if(typeof self.options.onLevels==='function')self.options.onLevels(levels||[]);
    },
    onTracks:function(tracks){
      self.updateArtControl('yozora-audio',[[-1,'Default']].concat((tracks.audio||[]).map(function(x){return [x.index,x.name||x.lang||('Audio '+(x.index+1))];})),-1);
      self.updateArtControl('yozora-subtitles',[['-1','Off']].concat((tracks.subtitles||[]).map(function(x){return [x.key||('hls:'+x.index),x.name||x.lang||('Subtitle '+(x.index+1))];})),'-1');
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
        if(name==='yozora-quality')self.setQuality(Number(value));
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
  style.textContent='.yozora-playback{width:100%;color:inherit;font:inherit}.yozora-playback__screen{position:relative;width:100%;aspect-ratio:16/9;background:#000;overflow:hidden}.yozora-playback__screen.artplayer-app{width:100%;height:auto;aspect-ratio:16/9;background:#000}.yozora-playback__screen .art-video-player{width:100%;height:100%}.yozora-playback__video{display:block;width:100%;height:100%;object-fit:contain;background:#000}.yozora-playback__status{min-height:20px;margin-top:8px;font-size:12px;opacity:.8}.yozora-playback__status[data-state="bad"]{color:#ef7777}.yozora-playback__status[data-state="good"]{color:#8bcf9a}';
  document.head.appendChild(style);
};
YozoraPlayback.prototype.load=function(source,options){
  if(!this.mounted)throw new Error('Call mount() before load().');
  if(Array.isArray(source))this.engine.loadCandidates(source,options||{});
  else this.engine.load(source,options||{});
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
  if(this.video&&this._playingHandler&&typeof this.video.removeEventListener==='function')this.video.removeEventListener('playing',this._playingHandler);
  this._playingHandler=null;
  if(this.engine){this.engine.destroyAll();this.engine=null;}
  if(this.art){try{this.art.destroy(false);}catch(error){this.emit('destroy-error',{message:error.message});}this.art=null;}
  if(this.root&&this.root.parentNode)this.root.parentNode.removeChild(this.root);
  this.root=null;this.screen=null;this.video=null;this.statusNode=null;this.container=null;this.mounted=false;
  this.emit('destroyed',{});
};
var rootWindow=typeof window!=='undefined'?window:root;
root.YozoraPlayback=YozoraPlayback;
})(typeof window!=='undefined'?window:this);
