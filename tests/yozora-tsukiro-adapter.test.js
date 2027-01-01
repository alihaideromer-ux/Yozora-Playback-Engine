'use strict';
const assert=require('assert');
const fs=require('fs');
const vm=require('vm');
const source=fs.readFileSync(require('path').join(__dirname,'../src/yozora-tsukiro-adapter.js'),'utf8');
const listeners={};
const video={
  currentTime:0,duration:120,volume:1,muted:false,style:{},
  addEventListener(type,fn){(listeners[type]||(listeners[type]=[])).push(fn)},
  removeEventListener(type,fn){listeners[type]=(listeners[type]||[]).filter(x=>x!==fn)},
  getBoundingClientRect(){return{left:0,top:0,width:640,height:360}}
};
function fire(type,event){(listeners[type]||[]).slice().forEach(fn=>fn(event||{}))}
const titleNode={textContent:''},skipButton={style:{}};
const controlsByName={},settings=[];
const art={
  layers:{
    'tsukiro-title':{firstElementChild:titleNode},
    'tsukiro-skip':{querySelector(){return skipButton}}
  },
  controls:{add(control){controlsByName[control.name]=control;if(control.name==='clock')control.mounted({textContent:''})}},
  setting:{add(setting){settings.push(setting)}},
  toggle(){this.toggled=true}
};
let loadArgs=null,destroyed=false,ended=0,timeValue=null,subtitleKey=null,playbackOptions=null;
function Playback(options){
  this.options=options;playbackOptions=options;this.art=art;this.video=video;
}
Playback.prototype.mount=function(){return this};
Playback.prototype.getVideo=function(){return video};
Playback.prototype.getPlayer=function(){return art};
Playback.prototype.load=function(source,options){loadArgs={source,options};return this};
Playback.prototype.setSubtitleTrack=function(key){subtitleKey=key;return this};
Playback.prototype.destroy=function(){destroyed=true};
const window={YozoraPlayback:Playback,Artplayer:{utils:{isMobile:false}}};
vm.runInNewContext(source,{window});
assert.strictEqual(typeof window.YozoraTsukiroPlayer,'function');
const player=new window.YozoraTsukiroPlayer({
  title:'Episode 3',proxyBase:'https://worker.test/proxy/stream',onTime:function(f){timeValue=f},onEnded:function(){ended++}
}).mount({});
assert.strictEqual(titleNode.textContent,'Episode 3');
assert.strictEqual(playbackOptions.proxyBase,'https://worker.test/proxy/stream');
assert.strictEqual(typeof player.getVideo,'function');
assert.strictEqual(player.getVideo(),video);
player.setTitle('Episode 4');assert.strictEqual(titleNode.textContent,'Episode 4');
assert.strictEqual(skipButton.style.display,'none');
assert.ok(controlsByName['tsukiro-cc'],'Caption toggle is present');
assert.strictEqual(settings[0].name,'tsukiro-captions');
player.updateCaptionTracks({subtitles:[{index:0,key:'hls:0',name:'English'}]});
controlsByName['tsukiro-cc'].click();
assert.strictEqual(subtitleKey,'hls:0');
settings[0].selector[0].onSelect({value:'140%',html:'Large'});
assert.strictEqual(player.captionState.size,'140%');
player.load('https://example.test/master.m3u8',{progress:.25,sessionId:'tsukiro-0-2'});
assert.strictEqual(loadArgs.source,'https://example.test/master.m3u8');
fire('loadedmetadata');
assert.strictEqual(video.currentTime,30);
player.load([{url:'https://example.test/one.m3u8'},{url:'https://example.test/two.m3u8'}],{startTime:47,sessionId:'tsukiro-0-3'});
assert.ok(Array.isArray(loadArgs.source));
assert.strictEqual(loadArgs.options.startTime,47);
assert.strictEqual(loadArgs.options.sessionId,'tsukiro-0-3');
video.currentTime=60;fire('timeupdate');
assert.strictEqual(timeValue,.5);
fire('ended');assert.strictEqual(ended,1);
player.toggle();assert.strictEqual(art.toggled,true);
player.destroy();assert.strictEqual(destroyed,true);
assert.strictEqual((listeners.timeupdate||[]).length,0);
console.log('Yozora Tsukiro adapter tests passed.');
