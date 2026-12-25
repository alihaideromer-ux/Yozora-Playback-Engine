'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const engine=fs.readFileSync(new URL('../src/core/hls-engine.js',import.meta.url),'utf8');
function createHarness(){
  let activeHls;
  function FakeHls(){this.handlers={};this.audioTracks=[];this.subtitleTracks=[];this.levels=[];activeHls=this;}
  FakeHls.isSupported=function(){return true;};
  FakeHls.Events={MEDIA_ATTACHED:'mediaAttached',MANIFEST_LOADING:'manifestLoading',AUDIO_TRACKS_UPDATED:'audioTracksUpdated',SUBTITLE_TRACKS_UPDATED:'subtitleTracksUpdated',AUDIO_TRACK_SWITCHED:'audioTrackSwitched',SUBTITLE_TRACK_SWITCH:'subtitleTrackSwitch',SUBTITLE_TRACK_LOADED:'subtitleTrackLoaded',MANIFEST_PARSED:'manifestParsed',LEVEL_SWITCHED:'levelSwitched',ERROR:'error'};
  FakeHls.ErrorTypes={NETWORK_ERROR:'networkError',MEDIA_ERROR:'mediaError'};
  FakeHls.prototype.on=function(name,callback){this.handlers[name]=callback;};
  FakeHls.prototype.loadSource=function(url){this.url=url;};
  FakeHls.prototype.attachMedia=function(){};
  FakeHls.prototype.destroy=function(){};
  FakeHls.prototype.startLoad=function(){};
  FakeHls.prototype.recoverMediaError=function(){};
  const context={window:{Hls:FakeHls},URL,setTimeout:function(){return 1;},clearTimeout:function(){},fetch:function(){}};
  vm.runInNewContext(engine,context);
  const events=[];
  const video={readyState:0,networkState:0,pause:function(){},removeAttribute:function(){},load:function(){},canPlayType:function(){return '';}};
  const player=new context.window.YozoraHLSPlayer({video,onEvent:function(type,detail){events.push({type,detail});}});
  player.loadCandidates([{url:'https://mega.example/master.m3u8',provider:'MegaPlay'},{url:'https://backup.example/master.m3u8',provider:'Backup'}]);
  return {player,events,get hls(){return activeHls;}};
}
for(const status of [400,403]){
  const h=createHarness();
  h.hls.handlers.error(null,{type:'networkError',details:'fragLoadError',fatal:false,
    response:{code:status},url:'https://fetch1.nexabloom.top/segment.ts',
    frag:{url:'https://fetch1.nexabloom.top/segment.ts',type:'main',sn:4,level:0}});
  assert.equal(h.player.candidateIndex,1,'HTTP '+status+' fragment denial should advance to the backup source');
  assert.equal(h.player.source.provider,'Backup');
  assert.ok(h.events.some(x=>x.type==='media-request-failed'&&x.detail.status===status&&x.detail.accessDenied));
  assert.ok(h.events.some(x=>x.type==='source-failover'&&x.detail.provider==='Backup'));
}
{
  const h=createHarness();
  h.player.candidates=[{url:'https://mega.example/master.m3u8',provider:'MegaPlay'}];
  h.player.candidateIndex=0;
  h.hls.handlers.error(null,{type:'networkError',details:'fragLoadError',fatal:false,
    response:{code:403},url:'https://fetch1.nexabloom.top/segment.ts',
    frag:{url:'https://fetch1.nexabloom.top/segment.ts',type:'main',sn:4,level:0}});
  assert.ok(h.events.some(x=>x.type==='failover-exhausted'));
  assert.ok(h.events.some(x=>x.type==='media-access-denied'&&x.detail.status===403));
}
console.log('MegaPlay HLS fragment failover tests passed.');
