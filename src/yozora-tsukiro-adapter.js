(function(root){
'use strict';
function YozoraTsukiroPlayer(options){
  this.options=options||{};
  this.playback=null;
  this.video=null;
  this.art=null;
  this._handlers=[];
  this._destroyed=false;
}
YozoraTsukiroPlayer.prototype.on=function(node,type,fn,options){
  node.addEventListener(type,fn,options);
  this._handlers.push([node,type,fn,options]);
};
YozoraTsukiroPlayer.prototype.mount=function(container){
  if(!root.YozoraPlayback)throw new Error('YozoraPlayback must be loaded before the Tsukiro adapter.');
  var self=this,options=this.options;
  this.playback=new root.YozoraPlayback({
    container:container,
    proxyBase:options.proxyBase||'',
    sessionKey:'tsukiro-player-session-v1',
    sessionId:options.sessionId||'',
    artplayerOptions:{
      theme:'#d9d9d4',autoplay:options.autoplay!==false,muted:options.muted!==false,
      playsInline:true,setting:true,playbackRate:true,aspectRatio:true,pip:false,
      gesture:false,fullscreen:true,miniProgressBar:true,mutex:true,lock:true,
      fastForward:true,autoOrientation:true,hotkey:true,
      layers:[
        {name:'tsukiro-title',html:'<span class="d-ttl"></span>',style:{position:'absolute',left:'14px',top:'10px'}},
        {name:'tsukiro-skip',html:'<button class="d-skip" type="button">Skip Intro ›</button>',style:{position:'absolute',right:'12px',bottom:'64px'},click:function(){
          var v=self.video;if(v&&isFinite(v.duration))v.currentTime=Math.min(v.duration,90);
        }}
      ]
    },
    onEvent:function(type,detail){
      if(typeof options.onEvent==='function')options.onEvent(type,detail);
    },
    onState:function(message,kind){
      if(typeof options.onState==='function')options.onState(message,kind);
    },
    onLevels:options.onLevels,
    onTracks:function(tracks){
      self.updateCaptionTracks(tracks);
      if(typeof options.onTracks==='function')options.onTracks(tracks);
    }
  }).mount(container);
  this.video=this.playback.getVideo();
  this.art=this.playback.getPlayer();
  if(!this.video||!this.art)throw new Error('The shared Yozora player did not expose its video and ArtPlayer instances.');
  this.setTitle(options.title);
  var skip=this.art.layers&&this.art.layers['tsukiro-skip'];
  if(skip&&skip.querySelector){
    var button=skip.querySelector('button');
    if(button)button.style.display='none';
  }
  var showSkip=function(){
    if(!skip||!skip.querySelector)return;
    var button=skip.querySelector('button'),t=Number(self.video.currentTime)||0;
    if(button)button.style.display=t>5&&t<90?'block':'none';
  };
  this.on(this.video,'timeupdate',function(){
    var d=Number(self.video.duration)||0,t=Number(self.video.currentTime)||0;
    if(d>0&&isFinite(d)&&typeof options.onTime==='function')options.onTime(t/d,t,d);
    showSkip();
  });
  ['loadedmetadata','durationchange','seeking'].forEach(function(type){
    self.on(self.video,type,function(){
      if(self.art&&self.art.controls&&self.art.controls.clock&&self.art.controls.clock.textContent!==undefined)self.updateClock();
      showSkip();
    });
  });
  this.on(this.video,'ended',function(){if(typeof options.onEnded==='function')options.onEnded();});
  this.addClock();
  this.addMobileGestures();
  this.addCaptionControls();
  return this;
};
YozoraTsukiroPlayer.prototype.setTitle=function(title){
  this.options.title=String(title||'');
  var layer=this.art&&this.art.layers&&this.art.layers['tsukiro-title'];
  if(layer&&layer.firstElementChild)layer.firstElementChild.textContent=this.options.title;
  return this;
};
YozoraTsukiroPlayer.prototype.getVideo=function(){return this.video;};
YozoraTsukiroPlayer.prototype.getPlayer=function(){return this.art;};
YozoraTsukiroPlayer.prototype.formatTime=function(value){
  var s=Math.floor(Number(value)||0),h=Math.floor(s/3600),m=Math.floor(s/60)%60;
  return(h?h+':':'')+String(m).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
};
YozoraTsukiroPlayer.prototype.addClock=function(){
  var self=this;
  if(!this.art||!this.art.controls||typeof this.art.controls.add!=='function')return;
  this.art.controls.add({name:'clock',position:'top',index:1,html:'00:00',mounted:function(node){
    self.clockNode=node;self.updateClock();
  }});
};
YozoraTsukiroPlayer.prototype.updateClock=function(){
  if(!this.clockNode||!this.video)return;
  var d=Number(this.video.duration),t=Number(this.video.currentTime)||0;
  this.clockNode.textContent=d===Infinity?'Live':this.formatTime(t)+' / '+this.formatTime(d);
};
YozoraTsukiroPlayer.prototype.addMobileGestures=function(){
  var self=this,v=this.video,a=this.art,bright=1,gesture=null;
  if(!v||!a)return;
  this.on(v,'click',function(e){
    if(!root.Artplayer||!root.Artplayer.utils||!root.Artplayer.utils.isMobile||a.isLock)return;
    var r=v.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
    if(x>.3&&x<.7&&y>.25&&y<.75)a.toggle();
  });
  if(v.style)v.style.touchAction='none';
  this.on(v,'dblclick',function(e){
    if(a.isLock)return;
    var r=v.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,d=x<.3?-10:x>.7?10:0;
    if(!d){if(root.Artplayer&&root.Artplayer.utils&&root.Artplayer.utils.isMobile)a.toggle();else a.fullscreen=!a.fullscreen;return;}
    var end=isFinite(v.duration)?v.duration:Infinity;
    v.currentTime=Math.min(end,Math.max(0,v.currentTime+d));
  });
  this.on(v,'touchstart',function(e){
    var t=e.touches[0],r=v.getBoundingClientRect();
    gesture=e.touches.length===1&&!a.isLock?{x:t.clientX,y:t.clientY,h:r.height,w:r.width,from:v.currentTime,to:null,mode:'',left:t.clientX<r.left+r.width/2,vol:v.muted?0:v.volume,br:bright}:null;
  },{passive:true});
  this.on(v,'touchmove',function(e){
    if(!gesture||e.touches.length!==1)return;
    var t=e.touches[0],dx=t.clientX-gesture.x,dy=gesture.y-t.clientY;
    if(!gesture.mode){if(Math.abs(dx)<12&&Math.abs(dy)<12)return;gesture.mode=Math.abs(dx)>Math.abs(dy)?'x':'y';}
    if(typeof e.preventDefault==='function')e.preventDefault();
    if(gesture.mode==='x'){
      if(!isFinite(v.duration))return;
      gesture.to=Math.min(v.duration,Math.max(0,gesture.from+dx/gesture.w*Math.min(v.duration,120)));
      if(a.notice)a.notice.show='Seek '+self.formatTime(gesture.to);
      return;
    }
    var delta=dy/gesture.h;
    if(gesture.left){bright=Math.min(1,Math.max(.3,gesture.br+delta));v.style.filter='brightness('+bright+')';if(a.notice)a.notice.show='Brightness '+Math.round(bright*100)+'%';}
    else{var volume=Math.min(1,Math.max(0,gesture.vol+delta));v.volume=volume;v.muted=volume===0;if(a.notice)a.notice.show='Volume '+Math.round(volume*100)+'%';}
  },{passive:false});
  this.on(v,'touchend',function(){if(gesture&&gesture.to!==null)v.currentTime=gesture.to;gesture=null;});
  this.on(v,'touchcancel',function(){gesture=null;});
};
YozoraTsukiroPlayer.prototype.captionDefaults=function(){
  return {on:false,track:0,size:'100%',color:'#fff',bg:'rgba(0,0,0,.75)'};
};
YozoraTsukiroPlayer.prototype.captionSave=function(){
  try{if(root.localStorage)root.localStorage.setItem('tsukiro-caption-settings-v1',JSON.stringify(this.captionState));}catch(e){}
};
YozoraTsukiroPlayer.prototype.captionStyle=function(){
  if(!root.document||!root.document.createElement)return;
  var node=root.document.getElementById('yozora-tsukiro-caption-style');
  if(!node){node=root.document.createElement('style');node.id='yozora-tsukiro-caption-style';(root.document.head||root.document.documentElement).appendChild(node);}
  node.textContent='.yozora-tsukiro-video::cue{font-size:'+this.captionState.size+';color:'+this.captionState.color+';background-color:'+this.captionState.bg+'}';
  if(this.video&&this.video.classList)this.video.classList.add('yozora-tsukiro-video');
};
YozoraTsukiroPlayer.prototype.applyCaptions=function(){
  var state=this.captionState||this.captionDefaults(),tracks=this._subtitleTracks||[];
  var key='-1';
  if(state.on&&tracks.length){var selected=tracks[Math.min(state.track,tracks.length-1)];key=selected.key||('hls:'+selected.index);}
  if(this.playback&&typeof this.playback.setSubtitleTrack==='function')this.playback.setSubtitleTrack(key);
  if(this.video&&this.video.textTracks){
    var nativeTracks=this.video.textTracks;
    for(var i=0;i<nativeTracks.length;i++){
      var track=nativeTracks[i];
      if(track.kind==='captions'||track.kind==='subtitles')track.mode=state.on&&!tracks.length&&i===0?'showing':'disabled';
    }
  }
  if(this.captionButton){
    this.captionButton.style.opacity=state.on?'1':'.5';
    if(this.captionButton.setAttribute)this.captionButton.setAttribute('aria-pressed',String(!!state.on));
  }
};
YozoraTsukiroPlayer.prototype.updateCaptionTracks=function(tracks){
  this._subtitleTracks=tracks&&Array.isArray(tracks.subtitles)?tracks.subtitles:[];
  if(this.captionState&&this.captionState.track>=this._subtitleTracks.length)this.captionState.track=Math.max(0,this._subtitleTracks.length-1);
  this.applyCaptions();
};
YozoraTsukiroPlayer.prototype.addCaptionControls=function(){
  var self=this,state=this.captionDefaults();
  try{if(root.localStorage){var saved=JSON.parse(root.localStorage.getItem('tsukiro-caption-settings-v1')||'null');if(saved&&typeof saved==='object')Object.keys(state).forEach(function(k){if(saved[k]!==undefined)state[k]=saved[k];});}}catch(e){}
  this.captionState=state;
  if(this.art&&this.art.controls&&typeof this.art.controls.add==='function'){
    this.art.controls.add({name:'tsukiro-cc',position:'right',index:5,html:'<b style="border:1.5px solid;border-radius:3px;padding:0 2px;font-size:9px;line-height:12px">CC</b>',tooltip:'Captions on/off',click:function(){
      state.on=!state.on;self.captionSave();self.applyCaptions();
      if(self.art&&self.art.notice)self.art.notice.show=state.on?'Captions on':'Captions off';
    },mounted:function(node){self.captionButton=node;self.applyCaptions();}});
  }
  if(this.art&&this.art.setting&&typeof this.art.setting.add==='function'){
    var option=function(name,key,items){
      var choices=items.map(function(item){return {html:item[0],value:item[1],default:item[1]===state[key]};});
      return {html:name,width:220,tooltip:(choices.find(function(x){return x.default;})||choices[0]).html,selector:choices,onSelect:function(item){
        state[key]=item.value;self.captionSave();self.captionStyle();return item.html;
      }};
    };
    this.art.setting.add({name:'tsukiro-captions',html:'Caption appearance',width:220,selector:[
      option('Size','size',[['Small','75%'],['Normal','100%'],['Large','140%'],['Extra large','180%']]),
      option('Colour','color',[['White','#fff'],['Yellow','#ff0'],['Cyan','#0ff']]),
      option('Background','bg',[['Dark','rgba(0,0,0,.75)'],['Light','rgba(0,0,0,.4)'],['None','transparent']])
    ]});
  }
  this.captionStyle();
  this.applyCaptions();
};
YozoraTsukiroPlayer.prototype.load=function(source,options){
  options=options||{};
  var self=this,at=Number(options.progress)||0;
  if(at>0&&at<1){
    var seek=function(){
      var d=Number(self.video&&self.video.duration)||0;
      if(d>0&&isFinite(d)){try{self.video.currentTime=d*at;}catch(e){}}
      self.video&&self.video.removeEventListener('loadedmetadata',seek);
    };
    this.on(this.video,'loadedmetadata',seek);
  }
  this.playback.load(source,{sessionId:options.sessionId||'',autoplay:options.autoplay!==false,startTime:Number(options.startTime)||0});
  return this;
};
YozoraTsukiroPlayer.prototype.toggle=function(){if(this.art)this.art.toggle();};
YozoraTsukiroPlayer.prototype.destroy=function(){
  this._destroyed=true;
  this._handlers.forEach(function(item){item[0].removeEventListener(item[1],item[2],item[3]);});
  this._handlers=[];
  if(this.playback)this.playback.destroy();
  this.playback=null;this.video=null;this.art=null;this.clockNode=null;
};
root.YozoraTsukiroPlayer=YozoraTsukiroPlayer;
})(window);
