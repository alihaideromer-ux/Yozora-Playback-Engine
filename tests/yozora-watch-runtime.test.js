'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var source=fs.readFileSync(__dirname+'/../src/yozora-watch-runtime.js','utf8');
var uiSource=fs.readFileSync(__dirname+'/../src/yozora-watch-ui.js','utf8');
var tests=[];
function testCase(name,fn){tests.push({name:name,fn:fn});}
function makeTarget(){
  return {children:[],appendChild:function(node){this.children.push(node);node.parentNode=this;},removeChild:function(node){this.children=this.children.filter(function(item){return item!==node;});node.parentNode=null;}};
}
function makeHarness(){
  var streams=[],players=[],windowListeners={};
  function Stream(options){
    this.options=options;this.season=options.season;this.episode=options.episode;this.mode=options.mode;this.resumeAt=options.resumeAt;this.selected=null;this.cancelled=0;this.provider='Xanime';streams.push(this);
  }
  Stream.prototype.search=async function(query){
    var results=[{id:42,title:'Example Anime',provider:'Xanime',score:99,providerId:'internal-id'}];
    this.options.onResults(results,query);
    return {query:query,results:results};
  };
  Stream.prototype.select=function(item){this.selected=item;this.options.onSelected(item);return item;};
  Stream.prototype.play=async function(query,options){
    var discovery=await this.search(query,options);
    if(!this.selected&&discovery.results&&discovery.results.length)this.select(discovery.results[0]);
    if(!this.selected)return {needsSelection:true,results:discovery.results||[],discovery:discovery};
    var resolution=await this.resolve();
    return {selected:this.selected,discovery:discovery,resolution:resolution,provider:resolution.provider,sources:resolution.sources};
  };
  Stream.prototype.resolve=async function(){
    var sources=[{url:'https://cdn.example/master.m3u8?token=secret-value',provider:'Xanime'}];
    this.options.onSources(sources,{provider:'Xanime',mode:this.mode,resumeAt:this.resumeAt,sessionId:'anilist-42-season-'+(this.season||1)+'-episode-'+this.episode});
    return {provider:'Xanime',sources:sources};
  };
  Stream.prototype.resolveAlternate=Stream.prototype.resolve;
  Stream.prototype.resolveProvider=Stream.prototype.resolve;
  Stream.prototype.setMode=function(mode){this.mode=mode;return mode;};
  Stream.prototype.cancel=function(){this.cancelled++;};
  function Playback(options){
    this.options=options;this.target=null;this.video={currentTime:0,duration:100,listeners:{},addEventListener:function(n,f){this.listeners[n]=f;},removeEventListener:function(n){delete this.listeners[n];}};this.loaded=[];this.destroyed=false;players.push(this);
  }
  Playback.prototype.mount=function(target){this.target=target;target.appendChild({kind:'player'});return this;};
  Playback.prototype.getVideo=function(){return this.video;};
  Playback.prototype.load=function(sources,opts){this.loaded.push({sources:sources,options:opts});return this;};
  ['setQuality','setAudioTrack','setSubtitleTrack','recover','reload'].forEach(function(method){Playback.prototype[method]=function(value){this.lastAction={method:method,value:value};return this;};});
  Playback.prototype.destroy=function(){this.destroyed=true;if(this.target)this.target.children=this.target.children.filter(function(n){return n.kind!=='player';});};
  function WatchUI(runtime){this.runtime=runtime;this.playerTarget=makeTarget();this.destroyed=false;this.rendered=[];}
  WatchUI.prototype.mount=function(target){this.target=target;target.appendChild({kind:'watch-ui'});return this;};
  WatchUI.prototype.updateContext=function(value){this.context=value;};
  WatchUI.prototype.refreshProviders=function(){};
  WatchUI.prototype.setStatus=function(value){this.status=value;};
  WatchUI.prototype.setError=function(value){this.error=value;};
  WatchUI.prototype.renderMode=function(){};
  WatchUI.prototype.setReleaseInfo=function(info){this.releaseInfo=info;};
  WatchUI.prototype.renderResults=function(value){this.rendered=value;};
  WatchUI.prototype.search=function(){return Promise.resolve();};
  WatchUI.prototype.destroy=function(){this.destroyed=true;if(this.target)this.target.children=this.target.children.filter(function(n){return n.kind!=='watch-ui';});};
  var win={YozoraStreamOrchestrator:Stream,YozoraPlayback:Playback,YozoraWatchUI:WatchUI,addEventListener:function(n,f){windowListeners[n]=f;},removeEventListener:function(n){delete windowListeners[n];}};
  var context={window:win,document:{querySelector:function(){return null;}},Date:Date,WeakMap:WeakMap,Promise:Promise,Error:Error,Number:Number,String:String,Object:Object,Array:Array,isFinite:isFinite};
  vm.runInNewContext(source,context);
  return {Runtime:win.YozoraWatchRuntime,target:makeTarget(),streams:streams,players:players,windowListeners:windowListeners};
}
function context(episodeId){
  return {contractVersion:1,media:{title:'Example Anime',seriesId:'series-1',episodeId:episodeId,season:1,episode:Number(episodeId),identities:{anilistId:123}},playback:{resumeAt:12,mode:'sub'}};
}
testCase('runtime facade parses as a classic browser script',function(){new vm.Script(source,{filename:'yozora-watch-runtime.js'});});
testCase('mount validates host contract and required stable media identity',async function(){
  var h=makeHarness();
  await assert.rejects(h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:{contractVersion:2,media:{title:'x',seriesId:'s',episodeId:'e'}}}),/Unsupported host contract/);
  await assert.rejects(h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:{contractVersion:1,media:{title:'x',episodeId:'e'}}}),/seriesId/);
});
testCase('mount composes existing SDKs and emits a versioned ready event',async function(){
  var h=makeHarness(),events=[];
  var runtime=await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1'),onEvent:function(e){events.push(e);}});
  assert.strictEqual(h.streams.length,1);
  assert.strictEqual(h.players.length,1);
  assert.strictEqual(h.players[0].target,runtime.ui.playerTarget);
  assert.strictEqual(h.target.children[0].kind,'watch-ui');
  assert.strictEqual(runtime.getRuntimeInfo().hostContractVersion,1);
  assert.strictEqual(events[0].type,'runtime.ready');
  assert.strictEqual(events[0].eventVersion,1);
  assert.strictEqual(events[0].media.episodeId,'1');
});
testCase('discovery exposes normalized result summaries and selection delegates to the orchestrator',async function(){
  var h=makeHarness(),runtime=await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1')});
  var found=await runtime.search('Example Anime');
  assert.strictEqual(found.count,1);
  assert.strictEqual(found.results[0].title,'Example Anime');
  assert.strictEqual(found.results[0].provider,'Xanime');
  assert.strictEqual(runtime.ui.rendered.length,1);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(found.results[0],'providerId'),false);
  var selected=runtime.selectResult(0);
  assert.strictEqual(selected.title,'Example Anime');
  assert.strictEqual(h.streams[0].selected.providerId,'internal-id');
});
testCase('automatic playback delegates discovery, confident selection and provider resolution to the shared engine',async function(){
  var h=makeHarness(),events=[];
  var runtime=await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1'),autoSearch:false,onEvent:function(e){events.push(e);}});
  var result=await runtime.play('Example Anime');
  assert.strictEqual(result.title,'Example Anime');
  assert.strictEqual(result.provider,'Xanime');
  assert.strictEqual(result.sourceCount,1);
  assert.strictEqual(h.players[0].loaded.length,1);
  assert.ok(events.some(function(e){return e.type==='discovery.selected';}));
  assert.ok(events.some(function(e){return e.type==='playback.source-ready';}));
});
testCase('resolution delegates to the existing playback SDK and host events never expose signed source URLs',async function(){
  var h=makeHarness(),events=[];
  var runtime=await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1'),onEvent:function(e){events.push(e);}});
  await runtime.search('Example Anime');runtime.selectResult(0);
  var result=await runtime.resolve();
  assert.strictEqual(result.provider,'Xanime');
  assert.strictEqual(result.sourceCount,1);
  assert.strictEqual(h.players[0].loaded.length,1);
  assert.strictEqual(h.players[0].loaded[0].options.fallbackStartTime,12,'host resume position is a fallback, not the player session authority');
  assert.strictEqual(h.players[0].loaded[0].options.sessionId,'anilist-42-season-1-episode-1','Runtime must pass the provider-independent session identity into the player');
  assert.strictEqual(h.streams[0].season,1,'Runtime must pass season identity into the orchestrator');
  assert.ok(events.some(function(e){return e.type==='playback.source-ready';}));
  assert.ok(!JSON.stringify(events).includes('master.m3u8'));
  assert.ok(!JSON.stringify(events).includes('secret-value'));
});
testCase('resume restoration is exposed as a normalized host event',async function(){
  var h=makeHarness(),events=[];
  await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1'),onEvent:function(e){events.push(e);}});
  h.players[0].options.onEvent('session-resume-applied',{position:42,duration:600,sessionId:'anilist-42-season-1-episode-1'});
  var resumed=events.filter(function(e){return e.type==='playback.resume-applied';})[0];
  assert.ok(resumed);
  assert.strictEqual(resumed.data.position,42);
  assert.strictEqual(resumed.data.target,42,'the player confirms the actual restored position as the applied target');
  h.players[0].options.onEvent('resume-failed',{actual:0,target:40});
  assert.ok(events.some(function(e){return e.type==='diagnostic.summary'&&e.data.code==='resume-failed';}));
});
testCase('host progress events are throttled and pause checkpoints are emitted',async function(){
  var h=makeHarness(),events=[];
  var runtime=await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1'),onEvent:function(e){events.push(e);}});
  var video=h.players[0].video;
  video.currentTime=5;video.listeners.timeupdate();
  var count=events.filter(function(e){return e.type==='playback.progress';}).length;
  assert.strictEqual(count,1);
  video.currentTime=9;video.listeners.timeupdate();
  assert.strictEqual(events.filter(function(e){return e.type==='playback.progress';}).length,1,'second progress event inside five seconds must be suppressed');
  video.listeners.pause();
  assert.strictEqual(events.filter(function(e){return e.type==='playback.progress';}).length,2,'pause must checkpoint progress');
  assert.strictEqual(events.filter(function(e){return e.type==='playback.progress';})[1].data.checkpoint,true);
});
testCase('episode context change preserves selected discovery identity for direct provider resolution',async function(){
  var h=makeHarness(),runtime=await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1'),autoSearch:false});
  await runtime.search('Example Anime');
  runtime.selectResult(0);
  var oldStream=h.streams[0];
  runtime.updateContext(context('2'));
  assert.strictEqual(oldStream.cancelled,1);
  assert.strictEqual(h.streams.length,2);
  assert.strictEqual(h.streams[1].selected.title,'Example Anime');
  assert.strictEqual(h.streams[1].selected.providerId,'internal-id');
  assert.strictEqual(runtime.selected.title,'Example Anime');
  assert.strictEqual(runtime.getDiscoveryResults()[0].title,'Example Anime');
  var result=await runtime.resolve();
  assert.strictEqual(result.provider,'Xanime');
  assert.strictEqual(h.players[1].loaded.length,1);
});
testCase('episode context change cancels old work, destroys old player and isolates stale callbacks',async function(){
  var h=makeHarness(),events=[];
  var runtime=await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1'),onEvent:function(e){events.push(e);}});
  var oldStream=h.streams[0],oldPlayer=h.players[0],oldEventCount=events.length;
  runtime.updateContext(context('2'));
  assert.strictEqual(oldStream.cancelled,1);
  assert.strictEqual(oldPlayer.destroyed,true);
  assert.strictEqual(h.streams.length,2);
  assert.strictEqual(h.players.length,2);
  assert.strictEqual(runtime.ui.context.media.episodeId,'2');
  assert.strictEqual(events[events.length-1].media.episodeId,'2');
  var before=events.length;
  oldStream.options.onSources([{url:'https://old.example/old.m3u8',provider:'Old'}],{provider:'Old'});
  assert.strictEqual(h.players[1].loaded.length,0);
  assert.strictEqual(events.length,before,'stale callbacks from the previous episode must be ignored');
  assert.ok(oldEventCount>0);
});
testCase('same-target mount reuses the existing runtime instead of creating duplicate players',async function(){
  var h=makeHarness(),opts={target:h.target,workerBase:'https://worker.example',context:context('1')};
  var first=await h.Runtime.mount(opts),second=await h.Runtime.mount(opts);
  assert.strictEqual(first,second);
  assert.strictEqual(h.players.length,1);
});
testCase('release metadata is exposed through Runtime info and forwarded to the UI',async function(){
  var h=makeHarness(),runtime=await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1')});
  var info=runtime.setReleaseInfo({version:'0.1.0',channel:'staging',engineVersion:'0.6.0',
    hostContract:{min:1,max:1},engineCompatibility:{min:'0.6.0',maxExclusive:'1.0.0'},fallbackUsed:true,loaderVersion:'1.0.0'});
  assert.strictEqual(info.releaseInfo.version,'0.1.0');
  assert.strictEqual(info.releaseInfo.fallbackUsed,true);
  assert.strictEqual(runtime.ui.releaseInfo.channel,'staging');
});
testCase('destroy is idempotent and releases player and listeners',async function(){
  var h=makeHarness(),runtime=await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1')});
  var player=h.players[0],video=player.video;
  runtime.destroy();runtime.destroy();
  assert.strictEqual(player.destroyed,true);
  assert.strictEqual(runtime.ui,null);
  assert.strictEqual(h.target.children.length,0);
  assert.strictEqual(video.listeners.timeupdate,undefined);
  assert.strictEqual(h.windowListeners.pagehide,undefined);
  assert.strictEqual(runtime.getRuntimeInfo().destroyed,true);
});
testCase('runtime status messages redact URLs and sensitive query values',async function(){
  var h=makeHarness(),events=[];
  await h.Runtime.mount({target:h.target,workerBase:'https://worker.example',context:context('1'),onEvent:function(e){events.push(e);}});
  h.streams[0].options.onState('Failed https://upstream.example/path?token=secret','bad');
  var event=events[events.length-1];
  assert.strictEqual(event.type,'runtime.status');
  assert.ok(!JSON.stringify(event).includes('upstream.example'));
  assert.ok(!JSON.stringify(event).includes('secret'));
});
(async function(){
  var failures=0;
  for(var i=0;i<tests.length;i++){
    try{await tests[i].fn();process.stdout.write('✓ '+tests[i].name+'\n');}
    catch(error){failures++;process.stderr.write('✗ '+tests[i].name+'\n'+error.stack+'\n');}
  }
  if(failures)process.exitCode=1;
})().catch(function(error){process.stderr.write(error.stack+'\n');process.exitCode=1;});
