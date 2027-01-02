(function(root,factory){
'use strict';
var api=factory(root);
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.YozoraYouTubeAdapter=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(root){
'use strict';
var apiPromise=null;
function emit(callback,type,detail){if(typeof callback==='function')callback({type:type,detail:detail||{},at:Date.now()});}
function loadApi(){
 if(root.YT&&root.YT.Player)return Promise.resolve(root.YT);
 if(apiPromise)return apiPromise;
 apiPromise=new Promise(function(resolve,reject){
  var previous=root.onYouTubeIframeAPIReady;
  var timer=setTimeout(function(){apiPromise=null;reject(new Error('YouTube IFrame API load timed out.'));},15000);
  root.onYouTubeIframeAPIReady=function(){clearTimeout(timer);if(typeof previous==='function')previous();resolve(root.YT);};
  var existing=document.querySelector('script[data-yozora-youtube-api]');
  if(!existing){var script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;script.setAttribute('data-yozora-youtube-api','');script.onerror=function(){clearTimeout(timer);apiPromise=null;reject(new Error('Unable to load YouTube IFrame API.'));};document.head.appendChild(script);}
 });
 return apiPromise;
}
function validate(descriptor,contract){
 if(!contract||typeof contract.validate!=='function')return {valid:false,errors:['YozoraPlayerContract is required']};
 var result=contract.validate(descriptor);
 if(!result.valid)return result;
 if(descriptor.playerType!=='youtube-embed')return {valid:false,errors:['youtube-embed descriptor required']};
 return result;
}
function mount(options){
 options=options||{};
 var descriptor=options.descriptor,container=options.container,contract=options.contract||root.YozoraPlayerContract;
 var check=validate(descriptor,contract);
 if(!check.valid)throw new TypeError('Invalid YouTube player descriptor: '+check.errors.join('; '));
 if(!container||typeof container.appendChild!=='function')throw new TypeError('A player container element is required.');
 var callback=options.onEvent,player=null,destroyed=false;
 var controller={
  play:function(){if(player)player.playVideo();},
  pause:function(){if(player)player.pauseVideo();},
  seek:function(seconds){if(player&&Number.isFinite(seconds)&&seconds>=0)player.seekTo(seconds,true);},
  setVolume:function(value){if(player&&Number.isFinite(value))player.setVolume(Math.max(0,Math.min(100,value)));},
  mute:function(){if(player)player.mute();},
  unmute:function(){if(player)player.unMute();},
  getCurrentTime:function(){return player?player.getCurrentTime():0;},
  getDuration:function(){return player?player.getDuration():0;},
  getState:function(){return player?player.getPlayerState():-1;},
  destroy:function(){destroyed=true;if(player){player.destroy();player=null;}container.textContent='';emit(callback,'destroyed');}
 };
 container.textContent='';
 emit(callback,'loading',{videoId:descriptor.external.videoId});
 return loadApi().then(function(YT){
  if(destroyed)return controller;
  var playerVars={playsinline:1,rel:0,origin:root.location&&root.location.origin||''};
  if(descriptor.external.playlistId){playerVars.listType='playlist';playerVars.list=descriptor.external.playlistId;}
  player=new YT.Player(container,{width:'100%',height:'100%',videoId:descriptor.external.videoId,playerVars:playerVars,events:{
   onReady:function(event){if(Number.isFinite(options.startSeconds)&&options.startSeconds>0)event.target.seekTo(options.startSeconds,true);emit(callback,'ready',{videoId:descriptor.external.videoId,startSeconds:Number.isFinite(options.startSeconds)?options.startSeconds:0});if(options.autoplay)event.target.playVideo();},
   onStateChange:function(event){var names={'-1':'unstarted',0:'ended',1:'playing',2:'paused',3:'buffering',5:'cued'};emit(callback,'statechange',{state:names[String(event.data)]||'unknown',stateCode:event.data,currentTime:event.target.getCurrentTime(),duration:event.target.getDuration()});},
   onError:function(event){emit(callback,'error',{code:event.data,message:'YouTube player error'});}
  }});
  emit(callback,'mounted',{playerType:'youtube-embed'});
  return controller;
 }).catch(function(error){emit(callback,'error',{message:error.message});throw error;});
}
return {mount:mount,validate:validate,loadApi:loadApi};
});
