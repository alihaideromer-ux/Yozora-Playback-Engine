const assert=require('assert');
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const engine=fs.readFileSync(path.join(__dirname,'../src/core/hls-engine.js'),'utf8');
function createHarness(){
  let activeHls;
  let hlsConfig;
  function FakeHls(config){this.config=config;hlsConfig=config;this.handlers={};this.audioTracks=[];this.subtitleTracks=[];this.levels=[];activeHls=this;}
  FakeHls.isSupported=function(){return true;};
  FakeHls.Events={MEDIA_ATTACHED:'mediaAttached',MANIFEST_LOADING:'manifestLoading',AUDIO_TRACKS_UPDATED:'audioTracksUpdated',SUBTITLE_TRACKS_UPDATED:'subtitleTracksUpdated',AUDIO_TRACK_SWITCHED:'audioTrackSwitched',SUBTITLE_TRACK_SWITCH:'subtitleTrackSwitch',SUBTITLE_TRACK_LOADED:'subtitleTrackLoaded',MANIFEST_PARSED:'manifestParsed',LEVEL_SWITCHED:'levelSwitched',ERROR:'error'};
  FakeHls.ErrorTypes={NETWORK_ERROR:'networkError',MEDIA_ERROR:'mediaError'};
  FakeHls.prototype.on=function(name,callback){this.handlers[name]=callback;};
  FakeHls.prototype.loadSource=function(url){this.url=url;};
  FakeHls.prototype.attachMedia=function(){};
  FakeHls.prototype.destroy=function(){};
  FakeHls.prototype.startLoad=function(){};
  FakeHls.prototype.recoverMediaError=function(){this.recoveryCalls=(this.recoveryCalls||0)+1;};
  const clearedTimers=[];
  const context={window:{Hls:FakeHls},URL,setTimeout:function(){return 1;},clearTimeout:function(id){clearedTimers.push(id);},fetch:function(){}};
  vm.runInNewContext(engine,context);
  const events=[];
  const video={readyState:0,networkState:0,pause:function(){},removeAttribute:function(){},load:function(){},canPlayType:function(){return '';}};
  const player=new context.window.YozoraHLSPlayer({video,onEvent:function(type,detail){events.push({type,detail});}});
  player.loadCandidates([{url:'https://mega.example/master.m3u8',provider:'MegaPlay'},{url:'https://backup.example/master.m3u8',provider:'Backup'}]);
  return {player,events,clearedTimers,get hls(){return activeHls;},get hlsConfig(){return hlsConfig;}};
}
{
  const h=createHarness();
  assert.strictEqual(h.hlsConfig.maxBufferLength,20,'target buffer should be reduced');
  assert.strictEqual(h.hlsConfig.maxMaxBufferLength,45,'forward buffer should have a maximum duration cap');
  assert.strictEqual(h.hlsConfig.backBufferLength,15,'back buffer should be reduced');
  h.player.video.currentTime=42;
  h.player.video.duration=600;
  h.player.video.readyState=4;
  h.player.video.networkState=2;
  h.player.video.buffered={length:1,start:function(){return 42;},end:function(){return 110;}};
  h.hls.handlers.error(null,{type:'mediaError',details:'bufferFullError',fatal:false,
    reason:'SourceBuffer append rejected',error:{message:'QuotaExceededError'},
    bufferLen:68,sourceBufferName:'video',mimeType:'video/mp4',
    frag:{url:'https://cdn.example/segment-9.m4s',type:'main',sn:9,level:1}});
  const event=h.events.find(function(x){return x.type==='hls-error';});
  assert.ok(event,'nonfatal HLS buffer errors should be emitted');
  assert.strictEqual(event.detail.errorMessage,'QuotaExceededError');
  assert.strictEqual(event.detail.reason,'SourceBuffer append rejected');
  assert.strictEqual(event.detail.bufferLen,68);
  assert.strictEqual(event.detail.sourceBufferName,'video');
  assert.strictEqual(event.detail.video.bufferAheadSeconds,68);
  assert.strictEqual(event.detail.video.bufferedEnd,110);
  h.player.nativeStallTimer=77;
  h.player.nativeStallStartedAt=Date.now()-1000;
  h.player.nativeStallReported=true;
  h.player.nativeHasPlayed=true;
  h.player.destroy();
  assert.ok(h.clearedTimers.indexOf(77)!==-1,'destroy should clear the pending native stall timer');
  assert.strictEqual(h.player.nativeStallTimer,null,'destroy should release the native stall timer reference');
  assert.strictEqual(h.player.nativeStallStartedAt,0,'destroy should reset the previous native stall start');
  assert.strictEqual(h.player.nativeStallReported,false,'destroy should reset the previous sustained-stall flag');
  assert.strictEqual(h.player.nativeHasPlayed,false,'destroy should reset native playback state');
}
for(const status of [400,403]){
  const h=createHarness();
  h.hls.handlers.error(null,{type:'networkError',details:'fragLoadError',fatal:false,
    response:{code:status},url:'https://fetch1.nexabloom.top/segment.ts',
    frag:{url:'https://fetch1.nexabloom.top/segment.ts',type:'main',sn:4,level:0}});
  assert.equal(h.player.candidateIndex,1,'HTTP '+status+' fragment denial should advance to the backup source');
  assert.equal(h.player.source.provider,'Backup');
  assert.ok(h.events.some(x=>x.type==='media-request-failed'&&x.detail.status===status&&x.detail.accessDenied));
  assert.ok(h.events.some(x=>x.type==='source-failed'&&x.detail.source.provider==='MegaPlay'&&x.detail.reason==='fragment-http-'+status),'the failed source must be identified before same-provider failover');
  assert.ok(h.events.some(x=>x.type==='source-failover'&&x.detail.provider==='Backup'));
}
{
  const h=createHarness();
  h.player.candidates=[{url:'https://mega.example/master.m3u8',provider:'MegaPlay'}];
  h.player.candidateIndex=0;
  h.player.video.currentTime=123.5;
  h.hls.handlers.error(null,{type:'networkError',details:'fragLoadError',fatal:false,
    response:{code:403},url:'https://fetch1.nexabloom.top/segment.ts',
    frag:{url:'https://fetch1.nexabloom.top/segment.ts',type:'main',sn:4,level:0}});
  const exhausted=h.events.find(x=>x.type==='failover-exhausted');
  assert.ok(exhausted,'single-source failure should report exhausted candidates');
  assert.strictEqual(exhausted.detail.currentTime,123.5,'provider fallback should receive the current playback checkpoint');
  assert.ok(h.events.some(x=>x.type==='media-access-denied'&&x.detail.status===403));
}

{
  const h=createHarness();
  h.player.loadCandidates([
    {url:'https://alpha.megaplay.example/files/a/master.m3u8',provider:'MegaPlay',server:'Alpha'},
    {url:'https://beta.megaplay.example/files/b/master.m3u8',provider:'MegaPlay',server:'Beta'}
  ]);
  h.hls.handlers.error(null,{type:'networkError',details:'fragLoadError',fatal:false,
    response:{code:403},url:'https://alpha.megaplay.example/segment.ts',
    frag:{url:'https://alpha.megaplay.example/segment.ts',type:'main',sn:4,level:0}});
  assert.strictEqual(h.player.candidateIndex,1,'the alternate server from the same provider should be selected');
  assert.strictEqual(h.player.source.provider,'MegaPlay','same-provider failover must not switch provider identity');
  assert.strictEqual(h.player.source.server,'Beta','the alternate server should be active');
  assert.ok(h.events.some(function(event){return event.type==='source-failed'&&event.detail.source.server==='Alpha';}));
  assert.ok(h.events.some(function(event){return event.type==='source-failover'&&event.detail.provider==='MegaPlay'&&event.detail.server==='Beta';}));
}

{
  const h=createHarness();
  h.hls.handlers.error(null,{type:'mediaError',details:'bufferAppendError',fatal:true,error:{message:'decode failed'}});
  assert.strictEqual(h.hls.recoveryCalls,1,'the first fatal media error should use the built-in recovery path');
  assert.strictEqual(h.player.candidateIndex,0,'the first media recovery should not switch sources immediately');
  h.hls.handlers.error(null,{type:'mediaError',details:'bufferAppendError',fatal:true,error:{message:'decode failed again'}});
  assert.strictEqual(h.player.candidateIndex,1,'a repeated fatal media error should fail over after bounded recovery');
  assert.ok(h.events.some(x=>x.type==='media-recovery-exhausted'&&x.detail.attempts===2));
  assert.ok(h.events.some(x=>x.type==='source-failed'&&x.detail.reason==='bufferAppendError'));
}

{
  let handlers={};
  const video={
    readyState:0,networkState:0,paused:true,currentTime:0,duration:0,error:{code:4,message:'unsupported media'},
    buffered:{length:0},canPlayType:function(){return 'maybe';},
    addEventListener:function(type,fn){handlers[type]=fn;},
    removeEventListener:function(type){delete handlers[type];},
    pause:function(){},removeAttribute:function(){},load:function(){}
  };
  const context={window:{Hls:{isSupported:function(){return false;}}},URL,setTimeout:function(){return 1;},clearTimeout:function(){},fetch:function(){}};
  vm.runInNewContext(engine,context);
  const events=[];
  const player=new context.window.YozoraHLSPlayer({video,onEvent:function(type,detail){events.push({type,detail});}});
  player.loadCandidates([
    {url:'https://native-a.example/master.m3u8',provider:'MegaPlay',server:'Native A'},
    {url:'https://native-b.example/master.m3u8',provider:'MegaPlay',server:'Native B'}
  ]);
  handlers.error();
  assert.strictEqual(player.candidateIndex,1,'native media errors should immediately advance to the alternate source');
  assert.strictEqual(player.source.server,'Native B','native failover should preserve same-provider server identity');
  assert.ok(events.some(x=>x.type==='native-media-error'&&x.detail.code===4));
  assert.ok(events.some(x=>x.type==='source-failed'&&x.detail.reason==='native-media-error'));
}

console.log('MegaPlay HLS fragment failover tests passed.');
