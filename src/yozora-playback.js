(function(root){
'use strict';
function YozoraPlayback(options){
  this.options=options||{};
  this.container=null;this.video=null;this.engine=null;this.root=null;this.statusNode=null;
  this.qualityNode=null;this.audioNode=null;this.subtitleNode=null;this.speedNode=null;
  this.mounted=false;
}
YozoraPlayback.prototype.emit=function(type,detail){
  var callback=this.options.onEvent;
  if(typeof callback==='function')callback(type,detail||{});
};
YozoraPlayback.prototype.setStatus=function(message,kind){
  if(this.statusNode){this.statusNode.textContent=message||'';this.statusNode.setAttribute('data-state',kind||'');}
  if(typeof this.options.onState==='function')this.options.onState(message||'',kind||'');
};
YozoraPlayback.prototype.mount=function(target){
  if(this.mounted)return this;
  var container=typeof target==='string'?document.querySelector(target):(target||this.options.container);
  if(!container)throw new Error('YozoraPlayback.mount requires a container element.');
  this.container=container;
  var doc=document,root=doc.createElement('div');root.className='yozora-playback';
  var screen=doc.createElement('div');screen.className='yozora-playback__screen';
  var video=this.options.video||doc.createElement('video');
  video.setAttribute('playsinline','');video.setAttribute('controls','');video.setAttribute('preload','metadata');
  if(!this.options.video)video.className='yozora-playback__video';
  screen.appendChild(video);root.appendChild(screen);this.video=video;
  if(this.options.ui!==false){
    var controls=doc.createElement('div');controls.className='yozora-playback__controls';
    this.qualityNode=this.makeSelect('Quality',[['-1','Auto']]);
    this.audioNode=this.makeSelect('Audio',[['-1','Default']]);
    this.subtitleNode=this.makeSelect('Subtitles',[['-1','Off']]);
    this.speedNode=this.makeSelect('Speed',[['0.5','0.5×'],['0.75','0.75×'],['1','1×'],['1.25','1.25×'],['1.5','1.5×'],['1.75','1.75×'],['2','2×']]);
    this.speedNode.value='1';
    controls.appendChild(this.qualityNode.parentNode);controls.appendChild(this.audioNode.parentNode);
    controls.appendChild(this.subtitleNode.parentNode);controls.appendChild(this.speedNode.parentNode);
    root.appendChild(controls);
    var self=this;
    this.qualityNode.addEventListener('change',function(){self.setQuality(Number(this.value));});
    this.audioNode.addEventListener('change',function(){self.setAudioTrack(Number(this.value));});
    this.subtitleNode.addEventListener('change',function(){self.setSubtitleTrack(this.value);});
    this.speedNode.addEventListener('change',function(){self.video.playbackRate=Number(this.value);});
  }
  this.statusNode=doc.createElement('div');this.statusNode.className='yozora-playback__status';this.statusNode.setAttribute('role','status');root.appendChild(this.statusNode);
  if(this.options.injectStyles!==false)this.injectStyles();
  container.appendChild(root);this.root=root;
  var self=this;
  this.engine=new rootWindow.YozoraHLSPlayer({
    video:video,proxyBase:this.options.proxyBase||'',
    onEvent:function(type,detail){self.emit(type,detail);},
    onState:function(message,kind){self.setStatus(message,kind);},
    onLevels:function(levels){self.populate(self.qualityNode,[['-1','Auto']].concat((levels||[]).map(function(x){return [String(x.index),x.height?x.height+'p':Math.round((x.bitrate||0)/1000)+' kbps'];})));if(typeof self.options.onLevels==='function')self.options.onLevels(levels||[]);},
    onTracks:function(tracks){self.updateTracks(tracks);if(typeof self.options.onTracks==='function')self.options.onTracks(tracks);}
  });
  this.mounted=true;
  this.emit('mounted',{video:video,container:container});
  return this;
};
var rootWindow=typeof window!=='undefined'?window:root;
YozoraPlayback.prototype.makeSelect=function(label,items){
  var wrap=document.createElement('label');wrap.className='yozora-playback__control';
  var caption=document.createElement('span');caption.textContent=label;
  var select=document.createElement('select');this.populate(select,items);
  wrap.appendChild(caption);wrap.appendChild(select);return select;
};
YozoraPlayback.prototype.populate=function(select,items){
  if(!select)return;while(select.firstChild)select.removeChild(select.firstChild);
  (items||[]).forEach(function(item){var option=document.createElement('option');option.value=item[0];option.textContent=item[1];select.appendChild(option);});
};
YozoraPlayback.prototype.updateTracks=function(tracks){
  this.populate(this.audioNode,[['-1','Default']].concat((tracks.audio||[]).map(function(x){return [String(x.index),x.name||x.lang||('Audio '+(x.index+1))];})));
  this.populate(this.subtitleNode,[['-1','Off']].concat((tracks.subtitles||[]).map(function(x){return [x.key||('hls:'+x.index),x.name||x.lang||('Subtitle '+(x.index+1))];})));
};
YozoraPlayback.prototype.injectStyles=function(){
  if(document.getElementById('yozora-playback-styles'))return;
  var style=document.createElement('style');style.id='yozora-playback-styles';
  style.textContent='.yozora-playback{width:100%;color:inherit;font:inherit}.yozora-playback__screen{position:relative;width:100%;aspect-ratio:16/9;background:#000;overflow:hidden}.yozora-playback__video{display:block;width:100%;height:100%;object-fit:contain;background:#000}.yozora-playback__controls{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.yozora-playback__control{display:flex;align-items:center;gap:7px;padding:7px 9px;border:1px solid #38383f;border-radius:7px;font-size:12px}.yozora-playback__control select{max-width:150px;background:#17171b;color:inherit;border:1px solid #444;padding:5px;border-radius:5px}.yozora-playback__status{min-height:20px;margin-top:8px;font-size:12px;opacity:.8}';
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
YozoraPlayback.prototype.destroy=function(){
  if(this.engine){this.engine.destroyAll();this.engine=null;}
  if(this.root&&this.root.parentNode)this.root.parentNode.removeChild(this.root);
  this.root=null;this.video=null;this.container=null;this.mounted=false;
  this.emit('destroyed',{});
};
root.YozoraPlayback=YozoraPlayback;
})(typeof window!=='undefined'?window:this);
