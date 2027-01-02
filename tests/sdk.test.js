'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var engine=fs.readFileSync(__dirname+'/../src/core/hls-engine.js','utf8');
var sdk=fs.readFileSync(__dirname+'/../src/yozora-playback.js','utf8');
var stream=fs.readFileSync(__dirname+'/../src/yozora-stream.js','utf8');
var capabilities=fs.readFileSync(__dirname+'/../src/provider-capabilities.js','utf8');
var preview=fs.readFileSync(__dirname+'/../preview/index.html','utf8');
function test(name,fn){try{fn();process.stdout.write('✓ '+name+'\\n');}catch(error){process.stderr.write('✗ '+name+'\\n'+error.stack+'\\n');process.exitCode=1;}}
test('engine, SDK and stream orchestrator parse as classic browser scripts',function(){
  new vm.Script(engine,{filename:'hls-engine.js'});
  new vm.Script(sdk,{filename:'yozora-playback.js'});
  new vm.Script(capabilities,{filename:'provider-capabilities.js'});
  new vm.Script(stream,{filename:'yozora-stream.js'});
});
test('standalone discovery-to-stream preview inline script parses',function(){
  var scripts=preview.match(/<script>([\s\S]*?)<\/script>/g)||[];
  assert.ok(scripts.length,'preview harness should include an inline application script');
  scripts.forEach(function(block,index){
    var code=block.replace(/^<script>/,'').replace(/<\/script>$/,'');
    new vm.Script(code,{filename:'preview-inline-'+index+'.js'});
  });
});
test('SDK and orchestrator expose stable integration surfaces',function(){
  var context={window:{},document:{},console:console,URLSearchParams:URLSearchParams};
  vm.runInNewContext(engine,context);
  vm.runInNewContext(sdk,context);
  vm.runInNewContext(capabilities,context);
  vm.runInNewContext(stream,context);
  var Player=context.window.YozoraPlayback,Stream=context.window.YozoraStreamOrchestrator;
  assert.strictEqual(typeof Player,'function');
  assert.strictEqual(typeof Stream,'function');
  ['mount','load','setQuality','setAudioTrack','setSubtitleTrack','recover','reload','getVideo','getPlayer','getSkipInterval','normalizeSkipInterval','refreshSkipControls','applySkip','destroy'].forEach(function(method){assert.strictEqual(typeof Player.prototype[method],'function',method+' should be public');});
  ['search','select','resolve','resolveNextProvider','resolveAlternate','resolveProvider','retryLookup','getProviderCapabilities','getProviderStatus','supportsProviderMode','setMode','restoreSession','readSession','saveSession','clearSession','cancel'].forEach(function(method){assert.strictEqual(typeof Stream.prototype[method],'function',method+' should be public');});
});
test('verified canonical title identities persist and bypass repeat discovery requests',function(){
  var context={window:{},URLSearchParams:URLSearchParams};
  vm.runInNewContext(stream,context);
  var Stream=context.window.YozoraStreamOrchestrator,records={},calls=0;
  var storage={getItem:function(key){return records[key]||null;},setItem:function(key,value){records[key]=value;},removeItem:function(key){delete records[key];}};
  var first=new Stream({workerBase:'https://worker.test',storage:storage,fetch:function(){calls++;}});
  var identity={id:16498,malId:16498,title:'Attack on Titan',aliases:['Shingeki no Kyojin'],provider:'Kitsu',providers:['Kitsu'],score:100};
  assert.strictEqual(first.rememberIdentity('Attack on Titan',identity),true,'a verified canonical identity should be stored');
  assert.strictEqual(first.rememberIdentity('Unmapped Title',{title:'Unmapped Title',score:100}),false,'an identity without a canonical ID must not be cached');
  var second=new Stream({workerBase:'https://worker.test',storage:storage,fetch:function(){calls++;}});
  var pending=second.search('Attack on Titan',{autoSelect:true});
  assert.strictEqual(typeof pending.then,'function','search should retain its promise interface');
  assert.strictEqual(second.selected.title,'Attack on Titan','the remembered identity should be selected synchronously');
  assert.strictEqual(calls,0,'a remembered identity should skip both catalogue and identity discovery requests');
});
test('orchestrator preserves skip metadata across legacy provider source envelopes',function(){
  var context={window:{},URLSearchParams:URLSearchParams};
  vm.runInNewContext(stream,context);
  var Stream=context.window.YozoraStreamOrchestrator;
  var orchestrator=new Stream({workerBase:'https://worker.test'});
  var legacy=orchestrator.normalizeSources({source:'https://cdn.test/master.m3u8',tracks:[{file:'https://cdn.test/en.vtt',label:'English'}],skip_data:{intro:[90,132],outro:[1280,1335]}},'AniWaves','https://aniwaves.test/');
  assert.strictEqual(legacy.length,1);
  assert.deepStrictEqual(Array.from(legacy[0].intro),[90,132]);
  assert.deepStrictEqual(Array.from(legacy[0].outro),[1280,1335]);
  assert.strictEqual(legacy[0].subtitles[0].file,'https://cdn.test/en.vtt');
  var nested=orchestrator.normalizeSources({result:{url:'https://cdn.test/episode.mp4',intro:{start:90,end:132},outro:[1280,1335]}},'Anixio','https://anixio.test/');
  assert.strictEqual(nested.length,1);
  assert.strictEqual(nested[0].intro.end,132);
  assert.deepStrictEqual(Array.from(nested[0].outro),[1280,1335]);
});
test('direct MP4 startup timing initializes its load clock before reporting source assignment',function(){
  assert.ok(/var self=this,seq=\+\+this\.sequence,loadStartedAt=Date\.now\(\);/.test(engine),'each source load must initialize its own startup clock');
  assert.ok(/Date\.now\(\)-loadStartedAt/.test(engine),'direct MP4 source assignment must report elapsed load time');
  assert.ok(engine.indexOf("direct-media-lifecycle")!==-1,'direct MP4 lifecycle events must expose startup timing');
  assert.ok(engine.indexOf("direct-media-first-frame")!==-1,'direct MP4 playback should measure its first rendered frame when supported');
  assert.ok(engine.indexOf("directReadyCalled")!==-1,'direct MP4 readiness must be handled only once per load');
});
test('playback-started is emitted once per source load despite repeated playing events',function(){
  var context={window:{},document:{}};
  vm.runInNewContext(sdk,context);
  var Player=context.window.YozoraPlayback,events=[];
  var player=Object.create(Player.prototype);
  player.options={onEvent:function(type,detail){events.push({type:type,detail:detail});}};
  player.engine={sequence:1,source:{provider:'MegaPlay'},candidateIndex:0};
  player.video={currentSrc:'https://cdn.test/master.m3u8',currentTime:5};
  assert.strictEqual(player.emitPlaybackStarted(),true,'the first playing event should report a successful source start');
  assert.strictEqual(player.emitPlaybackStarted(),false,'repeated playing events for the same load should be ignored');
  assert.strictEqual(events.length,1,'one source load should create one playback success event');
  player.engine.sequence=2;
  assert.strictEqual(player.emitPlaybackStarted(),true,'a new source load should report its own successful start');
  assert.strictEqual(events.length,2,'a different source load should create a new event');
});
test('player-owned playback sessions persist position and restore across provider changes',function(){
  var context={window:{},document:{},console:console};
  vm.runInNewContext(sdk,context);
  var Player=context.window.YozoraPlayback,records={},events=[];
  var storage={getItem:function(key){return records[key]||null;},setItem:function(key,value){records[key]=value;},removeItem:function(key){delete records[key];}};
  function makePlayer(sessionId,video){
    var player=Object.create(Player.prototype);
    player.options={onEvent:function(type,detail){events.push({type:type,detail:detail});}};
    player.sessionKey='yozora_player_session_v1';player.sessionId=sessionId;player.sessionTtlMs=30*24*60*60*1000;
    player.sessionStorage=storage;player.video=video;player._resumeTarget=0;player._resumeApplied=true;player._lastSessionSavedAt=0;
    player.emit=Player.prototype.emit;
    return player;
  }
  var first=makePlayer('anilist-901-episode-4',{currentTime:128,duration:600,readyState:4});
  assert.strictEqual(first.savePlaybackSession(true),true,'player should persist an active playback position');
  var stored=records['yozora_player_session_v1:anilist-901-episode-4'];
  assert.ok(stored,'session should be stored under stable media identity');
  assert.ok(!stored.includes('provider-a')&&!stored.includes('.m3u8'),'provider URLs must never be stored in the playback session');
  var secondVideo={currentTime:0,duration:600,readyState:1,seekable:{length:1,start:function(){return 0;},end:function(){return 600;}}};
  var second=makePlayer('anilist-901-episode-4',secondVideo),loaded=null;
  second.mounted=true;second.engine={load:function(source,options){loaded={source:source,options:options};}};
  second.load('https://provider-b.test/episode.m3u8',{sessionId:'anilist-901-episode-4',fallbackStartTime:44});
  assert.strictEqual(loaded.options.startTime,128,'a different provider must receive the saved position');
  assert.strictEqual(loaded.options.fallbackStartTime,44,'host progress remains available as a fallback without overriding the player-owned session');
  assert.strictEqual(second.applySavedPosition(),true,'saved position should apply once media metadata is ready and seekable');
  assert.strictEqual(secondVideo.currentTime,128);
  assert.ok(events.some(function(event){return event.type==='session-resume-applied'&&event.detail.position===128;}));
  var otherEpisode=makePlayer('anilist-901-episode-5',{currentTime:0,duration:600,readyState:1});
  assert.strictEqual(otherEpisode.readPlaybackSession(),null,'another episode must not inherit this episode position');
  var fallback=makePlayer('anilist-901-episode-6',{currentTime:0,duration:600,readyState:1}),fallbackLoad=null;
  fallback.mounted=true;fallback.engine={load:function(source,options){fallbackLoad=options;}};
  fallback.load('https://provider-c.test/episode.m3u8',{sessionId:'anilist-901-episode-6',fallbackStartTime:44});
  assert.strictEqual(fallbackLoad.startTime,44,'host progress should be used when the player has no saved session');
});
test('orchestrator emits a stable provider-independent session identity',function(){
  var context={window:{},URLSearchParams:URLSearchParams,encodeURIComponent:encodeURIComponent};
  vm.runInNewContext(stream,context);
  var Stream=context.window.YozoraStreamOrchestrator;
  var orchestrator=new Stream({season:2,episode:4});
  orchestrator.selected={id:901,malId:902,title:'Session Identity Series'};
  assert.strictEqual(orchestrator.getPlaybackSessionId(),'anilist-901-season-2-episode-4');
});
test('ArtPlayer remains the default UI adapter and headless mode remains available',function(){
  assert.ok(sdk.indexOf('this.options.ui!==false')!==-1);
  assert.ok(sdk.indexOf('rootWindow.Artplayer')!==-1);
  assert.ok(sdk.indexOf('artplayerOptions')!==-1);
});
test('subtitle selection enables the chosen HLS track and disables competing tracks',function(){
  var events=[];
  var player=Object.create(contextlessEnginePrototype());
  player.instance={subtitleDisplay:false,subtitleTrack:-1};
  player.externalTrackElements=[];
  player.externalTrackEntries=[];
  player.onEvent=function(type,detail){events.push({type:type,detail:detail});};
  player.emit=function(type,detail){this.onEvent(type,detail||{});};
  player.setSubtitleTrack('hls:2');
  assert.strictEqual(player.instance.subtitleDisplay,true);
  assert.strictEqual(player.instance.subtitleTrack,2);
  player.setSubtitleTrack('-1');
  assert.strictEqual(player.instance.subtitleDisplay,false);
  assert.strictEqual(player.instance.subtitleTrack,-1);
  var externalTrack={mode:'disabled',cues:[{startTime:0,endTime:2,text:'Hello'}]};
  player.externalTrackElements=[];
  player.externalTrackEntries=[{key:'external:0',index:0,name:'English',textTrack:externalTrack,loaded:true}];
  player.setSubtitleTrack('external:0');
  assert.strictEqual(player.instance.subtitleDisplay,false);
  assert.strictEqual(player.instance.subtitleTrack,-1);
  assert.strictEqual(externalTrack.mode,'showing');
  assert.ok(events.some(function(event){return event.type==='subtitle-selection'&&event.detail.kind==='hls';}));
  player.instance.subtitleTracks=[{name:'Arabic'},{name:'English'},{name:'French'}];
  player.setSubtitleTrack('hls:1');
  assert.strictEqual(player.instance.subtitleTrack,1,'the selected HLS track index must be applied');
  assert.strictEqual(player.instance.subtitleDisplay,true,'selecting a track must enable subtitle rendering');
  player.setSubtitleTrack('hls:9');
  assert.ok(events.some(function(event){return event.type==='subtitle-selection-error'&&/not present/.test(event.detail.reason);}));
});
function contextlessEnginePrototype(){
  var context={window:{},URL:function(){},setTimeout:setTimeout,clearTimeout:clearTimeout,fetch:function(){}};
  vm.runInNewContext(engine,context);
  return context.window.YozoraHLSPlayer.prototype;
}
test('manual quality selection switches explicitly labelled provider renditions and preserves position',function(){
  var events=[],loaded=[],proto=contextlessEnginePrototype(),player=Object.create(proto);
  player.candidates=[
    {url:'https://cdn.test/episode-1080.m3u8',quality:'1080p'},
    {url:'https://cdn.test/episode-720.m3u8',quality:'720p'},
    {url:'https://cdn.test/episode-480.m3u8',quality:'480p'}
  ];
  player.candidateIndex=0;player.video={currentTime:84.5};
  player.emit=function(type,detail){events.push({type:type,detail:detail});};
  player.load=function(source,options,keepCandidates){loaded.push({source:source,options:options,keepCandidates:keepCandidates});};
  player.setQuality('source:1');
  assert.strictEqual(player.candidateIndex,1);
  assert.strictEqual(loaded[0].source.quality,'720p');
  assert.strictEqual(loaded[0].options.startTime,84.5);
  assert.strictEqual(loaded[0].keepCandidates,true);
  assert.ok(events.some(function(event){return event.type==='source-quality-selected'&&event.detail.quality==='720p';}));
  player.setQuality('source:99');
  assert.strictEqual(loaded.length,1,'invalid source quality indices must be ignored');
});
test('quality menu includes explicitly labelled provider variants without treating fallback sources as qualities',function(){
  assert.ok(sdk.indexOf("distinctSourceQualities.length>1")!==-1,'multiple distinct explicit source qualities should be exposed');
  assert.ok(sdk.indexOf("['source:'+item.index,item.label]")!==-1,'source quality menu entries should retain their candidate index');
  assert.ok(sdk.indexOf("self.setQuality(value)")!==-1,'quality selection must preserve source: index values');
});
test('external WebVTT parser extracts valid timed cues and ignores metadata blocks',function(){
  var proto=contextlessEnginePrototype();
  var cues=proto.parseVttCues.call({parseVttTime:proto.parseVttTime},'WEBVTT\n\nNOTE sample\nignored\n\n00:00:01.000 --> 00:00:03.500\nHello world\n\n00:00:01.020 --> 00:00:02.040\nSecond cue');
  assert.strictEqual(cues.length,2);
  assert.strictEqual(cues[0].start,1);
  assert.strictEqual(cues[0].end,3.5);
  assert.strictEqual(cues[0].text,'Hello world');
  assert.strictEqual(cues[1].start,1.02);
  assert.throws(function(){proto.parseVttCues.call({parseVttTime:proto.parseVttTime},'not a subtitle file');},/not a WebVTT/);
});
test('provider resolvers are defined once and AnimeParadise keeps its extended timeout',function(){
  assert.strictEqual((stream.match(/StreamOrchestrator\.prototype\.resolveXanime=async function/g)||[]).length,1,'Xanime resolver must have one active definition');
  assert.strictEqual((stream.match(/StreamOrchestrator\.prototype\.resolveAnimeParadise=async function/g)||[]).length,1,'AnimeParadise resolver must have one active definition');
  assert.ok(stream.indexOf("'AnimeParadise provider',35000")!==-1,'AnimeParadise resolution must retain its 35-second timeout');
});
test('core exposes HLS capabilities required by integrations',function(){
  ['loadCandidates','load','setQuality','setAudioTrack','setSubtitleTrack','recover','reload','destroyAll'].forEach(function(method){assert.ok(engine.indexOf('YozoraHLSPlayer.prototype.'+method)!==-1,method+' should exist');});
});
test('MegaPlay source profile uses the measured HLS configuration only for MegaPlay',function(){
  var context={window:{},URLSearchParams:URLSearchParams};
  vm.runInNewContext(stream,context);
  var Stream=context.window.YozoraStreamOrchestrator;
  var orchestrator=new Stream({workerBase:'https://worker.test'});
  var mega=orchestrator.normalizeSources({sources:[{url:'https://mega.test/master.m3u8'}]},'MegaPlay','https://megaplay.buzz/');
  var xanime=orchestrator.normalizeSources({sources:[{url:'https://xanime.test/master.m3u8'}]},'Xanime','https://xanime.test/');
  assert.strictEqual(mega[0].playbackProfile,'megaplay-reference');
  assert.strictEqual(xanime[0].playbackProfile,undefined);
  var proto=contextlessEnginePrototype();
  var profile=proto.getHlsConfig.call({},mega[0]);
  var baseline=proto.getHlsConfig.call({},xanime[0]);
  assert.strictEqual(profile.lowLatencyMode,false);
  assert.strictEqual(profile.enableWorker,true);
  assert.strictEqual(profile.maxMaxBufferLength,45);
  assert.strictEqual(profile.backBufferLength,15);
  assert.strictEqual(profile.capLevelToPlayerSize,true);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(profile,'maxBufferLength'),false);
  assert.strictEqual(baseline.maxBufferLength,20);
  assert.strictEqual(baseline.capLevelToPlayerSize,undefined);
});
test('HLS source candidate failover advances and reports exhaustion',function(){
  var events=[],loaded=[];
  var proto=contextlessEnginePrototype();
  var player=Object.create(proto);
  player.candidates=[{url:'https://one.test/master.m3u8',provider:'One'},{url:'https://two.test/master.m3u8',provider:'Two'}];
  player.candidateIndex=0;
  player.emit=function(type,detail){events.push({type:type,detail:detail});};
  player.load=function(source,options){loaded.push({source:source,options:options});};
  assert.strictEqual(player.tryNextCandidate('fragment-http-403'),true);
  assert.strictEqual(player.candidateIndex,1);
  assert.strictEqual(loaded[0].source.provider,'Two');
  assert.strictEqual(player.tryNextCandidate('fragment-http-403'),false);
  assert.ok(events.some(function(event){return event.type==='source-failover'&&event.detail.provider==='Two';}));
  assert.ok(events.some(function(event){return event.type==='failover-exhausted';}));
});
test('fatal HLS fragment network errors advance to the next source candidate',function(){
  var activeHls=null,events=[],timers=[],networkStarts=0;
  function FakeHls(){this.handlers={};this.audioTracks=[];this.subtitleTracks=[];this.levels=[];activeHls=this;}
  FakeHls.isSupported=function(){return true;};
  FakeHls.Events={MEDIA_ATTACHED:'mediaAttached',MANIFEST_LOADING:'manifestLoading',AUDIO_TRACKS_UPDATED:'audioTracksUpdated',SUBTITLE_TRACKS_UPDATED:'subtitleTracksUpdated',AUDIO_TRACK_SWITCHED:'audioTrackSwitched',SUBTITLE_TRACK_SWITCH:'subtitleTrackSwitch',SUBTITLE_TRACK_LOADED:'subtitleTrackLoaded',MANIFEST_PARSED:'manifestParsed',LEVEL_SWITCHED:'levelSwitched',ERROR:'error'};
  FakeHls.ErrorTypes={NETWORK_ERROR:'networkError',MEDIA_ERROR:'mediaError'};
  FakeHls.prototype.on=function(name,callback){this.handlers[name]=callback;};
  FakeHls.prototype.loadSource=function(url){this.url=url;};
  FakeHls.prototype.attachMedia=function(){};
  FakeHls.prototype.destroy=function(){};
  FakeHls.prototype.startLoad=function(){networkStarts++;};
  FakeHls.prototype.recoverMediaError=function(){};
  var context={window:{Hls:FakeHls},URL:URL,setTimeout:function(callback){timers.push(callback);return timers.length;},clearTimeout:function(){},fetch:function(){}};
  vm.runInNewContext(engine,context);
  var video={readyState:0,networkState:0,pause:function(){},removeAttribute:function(){},load:function(){},canPlayType:function(){return '';}};
  var player=new context.window.YozoraHLSPlayer({video:video,onEvent:function(type,detail){events.push({type:type,detail:detail});}});
  player.loadCandidates([{url:'https://one.test/master.m3u8',provider:'One'},{url:'https://two.test/master.m3u8',provider:'Two'}]);
  activeHls.handlers[FakeHls.Events.ERROR](null,{type:'networkError',details:'fragLoadError',fatal:true,response:{code:403},url:'https://one.test/segment.ts',frag:{url:'https://one.test/segment.ts',type:'main',sn:1}});
  assert.strictEqual(player.candidateIndex,1,'fatal fragment failures should advance the candidate cursor');
  assert.strictEqual(player.source.provider,'Two','the next source should become active');
  assert.ok(events.some(function(event){return event.type==='media-request-failed'&&event.detail.status===403;}));
  assert.ok(events.some(function(event){return event.type==='source-failover'&&event.detail.provider==='Two';}));
  var retryEvents=[];
  var retryPlayer=new context.window.YozoraHLSPlayer({video:video,onEvent:function(type,detail){retryEvents.push({type:type,detail:detail});}});
  retryPlayer.load({url:'https://mega.test/master.m3u8',provider:'MegaPlay',playbackProfile:'megaplay-reference'});
  var startsBefore=networkStarts;
  activeHls.handlers[FakeHls.Events.ERROR](null,{type:'networkError',details:'fragLoadError',fatal:true,response:{code:0},url:'https://mega.test/segment.ts',frag:{url:'https://mega.test/segment.ts',type:'main',sn:1}});
  assert.strictEqual(networkStarts,startsBefore+1,'transient MegaPlay network failures should restart HLS loading');
  assert.strictEqual(retryPlayer.candidateIndex,0,'a transient MegaPlay failure should not immediately advance provider failover');
  assert.ok(retryEvents.some(function(event){return event.type==='recovery'&&event.detail.method==='network-restart';}));
  retryPlayer.load({url:'https://mega.test/forbidden.m3u8',provider:'MegaPlay',playbackProfile:'megaplay-reference'});
  startsBefore=networkStarts;
  activeHls.handlers[FakeHls.Events.ERROR](null,{type:'networkError',details:'fragLoadError',fatal:true,response:{code:403},url:'https://mega.test/forbidden.ts',frag:{url:'https://mega.test/forbidden.ts',type:'main',sn:2}});
  assert.strictEqual(networkStarts,startsBefore,'HTTP 403 must use fragment failover, not transient network restart');
  player.load({url:'https://solo.test/master.m3u8',provider:'Solo'});
  assert.strictEqual(player.candidates.length,1,'a direct source load must replace any previous candidate list');
  assert.strictEqual(player.candidates[0].provider,'Solo');
  assert.strictEqual(player.tryNextCandidate('solo-source-failed'),false,'a direct source load must not retry stale candidates from an earlier episode');
  var watchdogEvents=[];
  var watchdogPlayer=new context.window.YozoraHLSPlayer({video:video,onEvent:function(type,detail){watchdogEvents.push({type:type,detail:detail});}});
  watchdogPlayer.loadCandidates([{url:'https://watch-one.test/master.m3u8',provider:'WatchOne'},{url:'https://watch-two.test/master.m3u8',provider:'WatchTwo'}]);
  timers[timers.length-1]();
  assert.strictEqual(watchdogPlayer.candidateIndex,1,'the watchdog should advance to the next candidate when playback never becomes ready');
  assert.strictEqual(watchdogPlayer.source.provider,'WatchTwo');
  assert.ok(watchdogEvents.some(function(event){return event.type==='watchdog';}));
  assert.ok(watchdogEvents.some(function(event){return event.type==='source-failover'&&event.detail.provider==='WatchTwo';}));
  var reloadPlayer=new context.window.YozoraHLSPlayer({video:video});
  reloadPlayer.loadCandidates([{url:'https://reload-one.test/master.m3u8',provider:'ReloadOne'},{url:'https://reload-two.test/master.m3u8',provider:'ReloadTwo'}]);
  reloadPlayer.reload();
  assert.strictEqual(reloadPlayer.candidates.length,2,'reload must preserve the source candidate chain');
  assert.strictEqual(reloadPlayer.tryNextCandidate('reload-source-failed'),true,'fallback must remain available after reload');
  assert.strictEqual(reloadPlayer.source.provider,'ReloadTwo');
});
async function runOrchestratorTests(){
  var subtitleResolve,subtitleAdded=0,subtitleEvents=[],subtitleFetchCalls=0;
  var subtitleContext={window:{VTTCue:function(start,end,text){this.startTime=start;this.endTime=end;this.text=text;}},URL:URL,setTimeout:setTimeout,clearTimeout:clearTimeout,fetch:function(){subtitleFetchCalls++;return new Promise(function(resolve){subtitleResolve=resolve;});}};
  vm.runInNewContext(engine,subtitleContext);
  var subtitlePlayer=Object.create(subtitleContext.window.YozoraHLSPlayer.prototype);
  subtitlePlayer.sequence=5;subtitlePlayer.externalTrackEntries=[];subtitlePlayer.externalTrackElements=[];subtitlePlayer.generatedTextTracks=[];subtitlePlayer.pendingExternalTrackKey='';subtitlePlayer.proxyBase='';
  subtitlePlayer.video={addTextTrack:function(){subtitleAdded++;return {mode:'disabled',addCue:function(){},cues:[]};}};
  subtitlePlayer.emit=function(type,detail){subtitleEvents.push({type:type,detail:detail});};
  subtitlePlayer.prepareExternalTracks({subtitles:[{url:'https://subs.test/episode.vtt',label:'English'}]},5);
  assert.strictEqual(subtitleFetchCalls,0,'external subtitles must not download while the manifest is still starting');
  subtitlePlayer.loadExternalTracks(5);
  assert.strictEqual(subtitleFetchCalls,1,'external subtitle downloads should begin after playback startup is requested');
  subtitlePlayer.loadExternalTracks(5);
  assert.strictEqual(subtitleFetchCalls,1,'external subtitle downloads must start only once per source');
  subtitlePlayer.sequence=6;
  subtitleResolve({ok:true,status:200,headers:{get:function(){return 'text/vtt';}},text:function(){return Promise.resolve('WEBVTT\\n\\n00:00:01.000 --> 00:00:02.000\\nHello');}});
  await new Promise(function(resolve){setTimeout(resolve,0);});
  assert.strictEqual(subtitleAdded,0,'a subtitle request from an older playback sequence must not attach to the new source');
  assert.strictEqual(subtitleEvents.length,0,'stale subtitle completions should not emit current-session events');
  var calls=[],states=[],published=[];
  var context={window:{},URLSearchParams:URLSearchParams,encodeURIComponent:encodeURIComponent,setTimeout:setTimeout,clearTimeout:clearTimeout};
  vm.runInNewContext(stream,context);
  var Stream=context.window.YozoraStreamOrchestrator;
  var nativeFetchCalls=[];
  context.window.fetch=function(url){
    if(this!==context.window)throw new TypeError("Illegal invocation");
    nativeFetchCalls.push(url);
    return Promise.resolve({ok:true,status:200,text:function(){return Promise.resolve(JSON.stringify({results:[{id:12,title:'Native Fetch Test'}]}));}});
  };
  var nativeFetchStream=new Stream({workerBase:'https://worker.test'});
  var nativeFetchResult=await nativeFetchStream.search('Native Fetch Test',{waitForAll:true});
  assert.strictEqual(nativeFetchResult.results.length,1,'native window.fetch must retain its Window receiver');
  assert.strictEqual(nativeFetchCalls.length,2,'native window.fetch should query the retained Xanime catalogue and Kitsu identity sources concurrently');
  var transientCalls=0,transientLogs=[];
  var transientStream=new Stream({workerBase:'https://worker.test',fetch:async function(){
    transientCalls++;
    if(transientCalls===1)throw new TypeError('Failed to fetch');
    return {ok:true,status:200,text:async function(){return JSON.stringify({status:'ok'});}};
  },onLog:function(message){transientLogs.push(message);}});
  var transientResult=await transientStream.requestJson('/health','Worker health',1000);
  assert.strictEqual(transientResult.status,'ok','a transient browser fetch failure should recover on the bounded retry');
  assert.strictEqual(transientCalls,2,'a transient network failure should be retried exactly once');
  assert.ok(transientLogs.some(function(message){return message.indexOf('transient connection failure · retrying once')!==-1;}),'the retry should be visible in playback diagnostics');
  var httpCalls=0,httpStream=new Stream({workerBase:'https://worker.test',fetch:async function(){
    httpCalls++;
    return {ok:false,status:502,text:async function(){return JSON.stringify({error:'upstream unavailable'});}};
  }});
  var httpFailure=null;
  try{await httpStream.requestJson('/provider/megaplay','MegaPlay provider',1000);}catch(error){httpFailure=error;}
  assert.ok(httpFailure&&httpFailure.message.indexOf('HTTP 502')!==-1,'HTTP errors should preserve their status and message');
  assert.strictEqual(httpCalls,1,'provider HTTP errors must not be retried as browser network failures');
  var overlapCalls=[],completeMega;
  var overlap=new Stream({workerBase:'https://worker.test',fetch:function(url){
    overlapCalls.push(url);
    return new Promise(function(resolve){completeMega=resolve;});
  }});
  overlap.select({id:61014,malId:59741,title:'Overlap Guard Series'});
  var initialAttempt=overlap.resolve();
  var duplicateAttempt=overlap.resolveAlternate();
  assert.strictEqual(overlap.providerCursor,0,'a repeated alternate-provider click must not advance the active provider cursor');
  assert.strictEqual(overlapCalls.length,1,'concurrent resolve actions must share one in-flight provider request');
  completeMega({ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://cdn.test/overlap.m3u8'}]});}});
  var overlapResults=await Promise.all([initialAttempt,duplicateAttempt]);
  assert.strictEqual(overlapResults[0].provider,'MegaPlay','the original provider attempt should complete normally');
  assert.strictEqual(overlapResults[1].provider,'MegaPlay','a duplicate click should receive the existing provider-chain result');
  assert.strictEqual(overlapCalls.length,1,'a duplicate click must not start Xanime or consume another provider slot');
  var empty=new Stream({workerBase:'https://worker.test',fetch:async function(url){calls.push(url);return {ok:true,status:200,text:async function(){return JSON.stringify({results:[]});}};},onState:function(message){states.push(message);}});
  var emptyResult=await empty.search('Unknown anime',{waitForAll:true});
  assert.strictEqual(emptyResult.results.length,0);
  assert.strictEqual(calls.length,0,'unknown placeholder must not trigger a provider request');
  var noMatches=await empty.search('Made Up Series',{waitForAll:true});
  assert.strictEqual(noMatches.results.length,0);
  assert.strictEqual(calls.length,2,'discovery should use the active Xanime catalogue and Kitsu identity sources, not unstable playback providers or parked AniList');
  assert.ok(!calls.some(function(url){return /animegg-search|anizone-search|animeparadise-search/.test(url);}), 'unstable providers must not participate in title discovery');
  assert.ok(states[states.length-1].indexOf('No title matches found for all providers.')===0,'empty discovery should report the current all-provider no-match state');
  calls=[];
  var orchestrator=new Stream({workerBase:'https://worker.test',episode:3,fetch:async function(url){
    calls.push(url);
    if(url.indexOf('/provider/anime-search?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({results:[{id:777,title:'Selected Series',path:'/selected-series'}]});}};
    if(url.indexOf('/provider/megaplay?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://cdn.test/mega.m3u8'}]});}};
    if(url.indexOf('/provider/xanime?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,sources:[{url:'https://cdn.test/master.m3u8'}]});}};
    throw new Error('Unexpected request '+url);
  },onSources:function(sources){published.push(sources);}});
  await orchestrator.search('Selected Series',{waitForAll:true});
  orchestrator.select({id:777,title:'Selected Series',path:'/selected-series'});
  var resolved=await orchestrator.resolve();
  assert.strictEqual(resolved.provider,'MegaPlay','MegaPlay must be the primary resolver');
  var megaRequest=calls.find(function(url){return url.indexOf('/provider/megaplay?')!==-1;});
  assert.ok(megaRequest,'MegaPlay resolution should be requested after title discovery');
  assert.ok(megaRequest.indexOf('anilistId=777')!==-1);
  assert.ok(megaRequest.indexOf('title=Selected+Series')!==-1);
  assert.strictEqual(published[0][0].provider,'MegaPlay');
  assert.strictEqual(published[0][0].proxyBase,'https://worker.test/proxy/stream');
  var fallbackCalls=[];
  var fallback=new Stream({workerBase:'https://worker.test',episode:2,fetch:async function(url){
    fallbackCalls.push(url);
    if(url.indexOf('/provider/anime-search?')!==-1||url.indexOf('/provider/anime-identity?')!==-1||url.indexOf('/provider/anilist-search?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({results:[]});}};
    throw new Error('Unexpected request '+url);
  }});
  var discovered=await fallback.search('Rare Series',{waitForAll:true});
  assert.strictEqual(discovered.results.length,0,'discovery should rely on catalogue/identity sources, not unreliable playback providers');
  assert.ok(!fallbackCalls.some(function(url){return /animegg-search|anizone-search|animeparadise-search/.test(url);}), 'parked providers must not be queried during discovery');

  var kitsuCalls=[];
  var kitsuFallback=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    kitsuCalls.push(url);
    if(url.indexOf('/provider/anime-identity?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({provider:'Kitsu',results:[{id:88,title:'Mapped Series',provider:'Kitsu'}]});}};
    if(url.indexOf('/provider/anilist-search?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({results:[]});}};
    throw new Error('Unexpected request '+url);
  }});
  var mapped=await kitsuFallback.search('Mapped Series',{waitForAll:true});
  assert.strictEqual(mapped.provider,'Kitsu','Kitsu identity search should supply the canonical title match');
  assert.strictEqual(mapped.results[0].id,88);

  var aliasStream=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    if(url.indexOf('/provider/anime-search?')!==-1||url.indexOf('/provider/animeparadise-search?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({results:[]});}};
    if(url.indexOf('/provider/anime-identity?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({provider:'Kitsu',results:[{id:213805,malId:64534,title:'Koori no Jouheki 2nd Season',score:100,provider:'Kitsu'}]});}};
    if(url.indexOf('/provider/anilist-search?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({results:[{id:213805,malId:64534,title:'Koori no Jouheki 2nd Season'}]});}};
    throw new Error('Unexpected request '+url);
  }});
  var aliasMatch=await aliasStream.search('The Ramparts of Ice Season 2',{autoSelect:true});
  assert.strictEqual(aliasMatch.autoSelected,true,'a unique high-confidence alternate-title match should auto-select');
  assert.strictEqual(aliasMatch.selected.title,'Koori no Jouheki 2nd Season');
  assert.strictEqual(aliasStream.selected.id,213805);
  var priorityCalls=[],priorityPublished=[];
  var priority=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    priorityCalls.push(url);
    if(url.indexOf('/provider/megaplay?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://mega.test/master.m3u8'}]});}};
    if(url.indexOf('/provider/xanime?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,sources:[{url:'https://xanime.test/master.m3u8'}]});}};
    if(url.indexOf('/provider/animeparadise?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://ap.test/master.m3u8'}]});}};
    throw new Error('Unexpected request '+url);
  },onSources:function(sources,detail){priorityPublished.push(detail.provider);}});
  priority.select({id:44,title:'Priority Series'});
  var first=await priority.resolve();
  assert.strictEqual(first.provider,'MegaPlay');
  assert.ok(priorityCalls[0].indexOf('/provider/megaplay?')!==-1,'MegaPlay must be attempted first');
  var second=await priority.resolveNextProvider('MegaPlay playback failed');
  assert.strictEqual(second.provider,'Xanime','Xanime must be the second provider after a playback-level failure');
  assert.deepStrictEqual(priorityPublished,['MegaPlay','Xanime']);
  var fallbackPolicyCalls=[];
  var fallbackPolicy=new Stream({workerBase:'https://worker.test'});
  fallbackPolicy.select({id:9,malId:9,title:'Fallback Policy Series'});
  fallbackPolicy.resolveMegaPlay=async function(){fallbackPolicyCalls.push('MegaPlay');throw new Error('MegaPlay unavailable');};
  fallbackPolicy.resolveXanime=async function(){fallbackPolicyCalls.push('Xanime');throw new Error('Xanime unavailable');};
  fallbackPolicy.resolveAnimeDunya=async function(){fallbackPolicyCalls.push('AnimeDunya');throw new Error('AnimeDunya unavailable');};
  fallbackPolicy.resolveAnimeGG=async function(){fallbackPolicyCalls.push('AnimeGG');throw new Error('parked AnimeGG must not run');};
  fallbackPolicy.resolveAniZone=async function(){fallbackPolicyCalls.push('AniZone');throw new Error('parked AniZone must not run');};
  fallbackPolicy.resolveAnimeParadise=async function(){fallbackPolicyCalls.push('AnimeParadise');throw new Error('parked AnimeParadise must not run');};
  fallbackPolicy.resolveMegaVid=async function(){fallbackPolicyCalls.push('MegaVid');return {provider:'MegaVid',sources:[{url:'https://megavid.test/master.m3u8'}]};};
  var fallbackPolicyResult=await fallbackPolicy.resolve();
  assert.strictEqual(fallbackPolicyResult.provider,'MegaVid','automatic fallback should skip all three parked providers and continue to MegaVid');
  assert.deepStrictEqual(fallbackPolicyCalls,['MegaPlay','Xanime','AnimeDunya','MegaVid']);
  var manualParkedCalls=[];
  fallbackPolicy.resolveAnimeGG=async function(){manualParkedCalls.push('AnimeGG');return {provider:'AnimeGG',sources:[{url:'https://animegg.test/master.m3u8'}]};};
  var manualParked=await fallbackPolicy.resolveProvider('AnimeGG','manual Lab check');
  assert.strictEqual(manualParked.provider,'AnimeGG','parked providers should remain directly testable');
  assert.deepStrictEqual(manualParkedCalls,['AnimeGG']);
  var sessionData={};
  var fakeStorage={getItem:function(key){return Object.prototype.hasOwnProperty.call(sessionData,key)?sessionData[key]:null;},setItem:function(key,value){sessionData[key]=value;},removeItem:function(key){delete sessionData[key];}};
  var firstSession=new Stream({workerBase:'https://worker.test',episode:4,mode:'sub',sessionKey:'session-test',storage:fakeStorage,fetch:async function(url){
    if(url.indexOf('/provider/megaplay?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://mega.test/session.m3u8'}]});}};
    throw new Error('Unexpected initial session request '+url);
  }});
  firstSession.select({id:901,malId:902,title:'Session Restore Series',path:'/session-series',provider:'MegaPlay',providerId:'mega-generic',providerIds:{kitsu:'kitsu-123',animeparadise:'ap-session-456'},animeParadiseId:'ap-session-456'});
  await firstSession.resolve();
  assert.ok(sessionData['session-test'],'successful playback must persist a session');
  var saved=JSON.parse(sessionData['session-test']);
  assert.strictEqual(saved.provider,'MegaPlay');
  assert.strictEqual(saved.episode,4);
  assert.strictEqual(saved.selected.providerIds.animeparadise,'ap-session-456','provider-specific identities must survive session storage');
  assert.strictEqual(saved.selected.animeParadiseId,'ap-session-456','the direct AnimeParadise identity must survive session storage');
  assert.ok(!JSON.stringify(saved).includes('session.m3u8'),'session storage must never retain expiring stream URLs');
  var restoreCalls=[],restorePublished=[];
  var restoredStream=new Stream({workerBase:'https://worker.test',episode:4,sessionKey:'session-test',storage:fakeStorage,fetch:async function(url){
    restoreCalls.push(url);
    if(url.indexOf('/provider/megaplay?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://mega.test/fresh-session.m3u8'}]});}};
    throw new Error('Unexpected restore request '+url);
  },onSources:function(sources,detail){restorePublished.push(detail.provider);}});
  var restored=await restoredStream.restoreSession();
  assert.strictEqual(restored.restored,true,'valid saved sessions should restore');
  assert.strictEqual(restored.provider,'MegaPlay');
  assert.strictEqual(restoredStream.selected.providerIds.animeparadise,'ap-session-456','restored selection must retain provider-specific IDs');
  assert.strictEqual(restoredStream.selected.animeParadiseId,'ap-session-456','restored selection must retain AnimeParadise fast-path identity');
  assert.strictEqual(restoreCalls.length,1,'restore should request only the previously successful provider, without title discovery');
  assert.ok(restoreCalls[0].indexOf('/provider/megaplay?')!==-1);
  assert.deepStrictEqual(restorePublished,['MegaPlay']);
  var recoveryCalls=[],recoveryLogs=[],recoveryPublished=[];
  var recoveringStream=new Stream({workerBase:'https://worker.test',episode:4,sessionKey:'session-test',storage:fakeStorage,fetch:async function(url){
    recoveryCalls.push(url);
    if(url.indexOf('/provider/megaplay?')!==-1)return {ok:false,status:503,text:async function(){return JSON.stringify({error:'MegaPlay temporarily unavailable'});}};
    if(url.indexOf('/provider/xanime?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,sources:[{url:'https://xanime.test/recovered-session.m3u8'}]});}};
    if(url.indexOf('/provider/megavid?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://megavid.test/after-restore.m3u8'}]});}};
    if(url.indexOf('/provider/anime-search?')!==-1||url.indexOf('/provider/animeparadise-search?')!==-1||url.indexOf('/provider/anime-identity?')!==-1||url.indexOf('/provider/anilist-search?')!==-1)throw new Error('title discovery must not run before remaining saved-identity providers are attempted');
    throw new Error('Unexpected recovery request '+url);
  },onLog:function(message){recoveryLogs.push(message);},onSources:function(sources,detail){recoveryPublished.push({provider:detail.provider,restored:detail.restored});}});
  var recovered=await recoveringStream.restoreSession();
  assert.strictEqual(recovered.restored,true,'a saved session should recover when its original provider fails but a later provider works');
  assert.strictEqual(recovered.recovered,true,'alternate-provider recovery should be identified separately');
  assert.strictEqual(recovered.savedProvider,'MegaPlay');
  assert.strictEqual(recovered.provider,'Xanime','the actual successful alternate provider must be returned');
  assert.deepStrictEqual(recoveryCalls.map(function(url){return url.split('/provider/')[1].split('?')[0];}),['megaplay','xanime'],'remaining providers must be attempted before any fresh title discovery');
  assert.ok(recoveryLogs.some(function(message){return message.indexOf('Saved provider route unavailable · MegaPlay')===0;}),'the saved route failure should be explicit in diagnostics');
  assert.ok(recoveryLogs.some(function(message){return message.indexOf('Session recovery · trying next provider · Xanime')===0;}),'the next provider attempt should be explicit in diagnostics');
  assert.deepStrictEqual(recoveryPublished,[{provider:'Xanime',restored:true}]);
  var nextAfterRestore=await recoveringStream.resolveNextProvider('post-restore manual retry');
  assert.strictEqual(nextAfterRestore.provider,'MegaVid','provider cursor should skip parked providers after the recovered provider');
  var megaVidRecoveryUrl=recoveryCalls[recoveryCalls.length-1];
  assert.ok(megaVidRecoveryUrl.indexOf('/provider/megavid?')!==-1,'the next automatic route after Xanime should be MegaVid');
  assert.deepStrictEqual(recoveryPublished,[{provider:'Xanime',restored:true},{provider:'MegaVid',restored:false}],'normal retries must not be mislabeled as session restoration');
  var wrongEpisode=new Stream({workerBase:'https://worker.test',episode:5,sessionKey:'session-test',storage:fakeStorage,fetch:async function(){throw new Error('wrong-episode session must not resolve');}});
  var skipped=await wrongEpisode.restoreSession();
  assert.strictEqual(skipped.restored,false,'a session from another episode must not be reused');
  var missing=new Stream({workerBase:'https://worker.test',fetch:async function(){throw new Error('should not be called');}});
  var rejected=false;try{await missing.resolve();}catch(error){rejected=/select a valid anime title/i.test(error.message);}
  assert.ok(rejected,'provider resolution requires an explicit selected title');
}
async function runBilingualTitleTests(){
  var calls=[];
  var context={window:{},URLSearchParams:URLSearchParams,encodeURIComponent:encodeURIComponent};
  vm.runInNewContext(stream,context);
  var Stream=context.window.YozoraStreamOrchestrator;
  var bilingualStream=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    calls.push(url);
    var parsed=new URL(url),path=parsed.pathname,q=parsed.searchParams.get('q')||'';
    if(path==='/provider/anime-search'){
      if(q==='Attack on Titan'||q==='Shingeki no Kyojin')return {ok:true,status:200,text:async function(){return JSON.stringify({results:[{
        id:16498,malId:16498,title:'Attack on Titan',aliases:['Attack on Titan','Shingeki no Kyojin','進撃の巨人'],path:'/watch/attack-on-titan',provider:'Xanime'
      }]});}};
      return {ok:true,status:200,text:async function(){return JSON.stringify({results:[]});}};
    }
    if(path==='/provider/animeparadise-search')return {ok:true,status:200,text:async function(){return JSON.stringify({results:[]});}};
    if(path==='/provider/anime-identity')return {ok:true,status:200,text:async function(){return JSON.stringify({provider:'Kitsu',results:[{
      id:16498,malId:16498,title:'Attack on Titan',englishTitle:'Attack on Titan',romajiTitle:'Shingeki no Kyojin',nativeTitle:'進撃の巨人',
      aliases:['Attack on Titan','Shingeki no Kyojin','進撃の巨人'],score:100,provider:'Kitsu'
    }]});}};
    if(path==='/provider/anilist-search')return {ok:true,status:200,text:async function(){return JSON.stringify({results:[{
      id:16498,malId:16498,title:'Attack on Titan',english:'Attack on Titan',romaji:'Shingeki no Kyojin',native:'進撃の巨人',
      aliases:['Attack on Titan','Shingeki no Kyojin','進撃の巨人']
    }]});}};
    throw new Error('Unexpected request '+url);
  }});
  var result=await bilingualStream.search('進撃の巨人',{waitForAll:true});
  assert.ok(result.results.length,'Japanese native title should be accepted as a usable search query');
  assert.strictEqual(result.results[0].id,16498,'Japanese, English and romaji variants should resolve to one anime identity');
  assert.ok(result.results[0].aliases.indexOf('Shingeki no Kyojin')!==-1,'romaji alias should be retained');
  assert.ok(result.results[0].aliases.indexOf('進撃の巨人')!==-1,'Japanese native alias should be retained');
  assert.ok(calls.some(function(url){return url.indexOf('q=Attack%20on%20Titan')!==-1||url.indexOf('q=Attack+on+Titan')!==-1;}),'English aliases should be searched against the streaming catalogue');
  assert.ok(calls.some(function(url){return url.indexOf('q=Shingeki%20no%20Kyojin')!==-1||url.indexOf('q=Shingeki+no+Kyojin')!==-1;}),'romaji aliases should be searched against the streaming catalogue');
}

async function runProgressiveDiscoveryTests(){
  var pending=[],calls=[],updates=[];
  var context={window:{},URLSearchParams:URLSearchParams,encodeURIComponent:encodeURIComponent};
  vm.runInNewContext(stream,context);
  var Stream=context.window.YozoraStreamOrchestrator;
  var progressive=new Stream({workerBase:'https://worker.test',fetch:function(url){
    calls.push(url);
    if(url.indexOf('/provider/anime-search?')!==-1){
      return Promise.resolve({ok:true,status:200,text:async function(){return JSON.stringify({results:[{
        id:99001,malId:99002,title:'Fast Path Anime',aliases:['Fast Path Anime'],path:'/fast-path',provider:'Xanime'
      }]});}});
    }
    return new Promise(function(resolve){pending.push({url:url,resolve:resolve});});
  },onResults:function(items){updates.push(items.map(function(item){return item.title;}));}});
  var early=await progressive.search('Fast Path Anime');
  assert.strictEqual(early.partial,true,'search should return as soon as a useful provider result is available');
  assert.strictEqual(early.pending,true,'early results must identify that enrichment is still running');
  assert.strictEqual(early.results[0].title,'Fast Path Anime');
  assert.strictEqual(pending.length,1,'the active Kitsu identity source should continue enriching Xanime discovery in the background');
  pending.forEach(function(task,index){
    var name='Kitsu';
    task.resolve({ok:true,status:200,text:async function(){return JSON.stringify({results:[{
      id:99001,malId:99002,title:'Fast Path Anime',aliases:['Fast Path Anime','Fast Path Alias'],provider:name
    }]});}});
  });
  await new Promise(function(resolve){setTimeout(resolve,20);});
  assert.ok(updates.length>=2,'late provider results should progressively refresh the result callback');
  assert.ok(updates[updates.length-1].length>=1,'final merged results should remain available');
  var count=calls.length;
  var cached=await progressive.search('Fast Path Anime',{waitForAll:true});
  assert.strictEqual(cached.cached,true,'completed title searches should be served from cache');
  assert.strictEqual(calls.length,count,'a cache hit should not issue more provider requests');
  assert.strictEqual(cached.results[0].id,99001,'cached results should preserve canonical identity');

  var conflicting=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    if(url.indexOf('/provider/anime-search?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({results:[{id:111,title:'Shared Display Title',provider:'Xanime'}]});}};
    if(url.indexOf('/provider/anime-identity?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({results:[{id:222,title:'Shared Display Title',provider:'Kitsu'}]});}};
    return {ok:true,status:200,text:async function(){return JSON.stringify({results:[]});}};
  }});
  var conflicts=await conflicting.search('Shared Display Title',{waitForAll:true});
  assert.strictEqual(conflicts.results.length,2,'identical display titles with conflicting canonical IDs must remain separate anime identities');
  assert.strictEqual(conflicts.results.map(function(item){return item.id;}).sort().join(','),'111,222');
}


async function runFastAutoSelectTests(){
  var pending=[],calls=[];
  var context={window:{},URLSearchParams:URLSearchParams,encodeURIComponent:encodeURIComponent};
  vm.runInNewContext(stream,context);
  var Stream=context.window.YozoraStreamOrchestrator;
  var fast=new Stream({workerBase:'https://worker.test',fetch:function(url){
    calls.push(url);
    if(url.indexOf('/provider/anime-search?')!==-1){
      return Promise.resolve({ok:true,status:200,text:async function(){return JSON.stringify({results:[{
        id:61014,malId:59741,title:'Toaru Anbu no ITEM',aliases:['Toaru Anbu no ITEM'],path:'/toaru-anbu-no-item',provider:'Xanime'
      }]});}});
    }
    return new Promise(function(resolve){pending.push({url:url,resolve:resolve});});
  }});
  var started=Date.now();
  var result=await fast.search('Toaru Anbu no ITEM',{autoSelect:true});
  var elapsed=Date.now()-started;
  assert.strictEqual(result.autoSelected,true,'an exact catalogue match should auto-select before slower identity requests finish');
  assert.strictEqual(result.partial,true,'fast auto-selection should report that discovery was intentionally short-circuited');
  assert.strictEqual(result.selected.id,61014,'the canonical AniList identity must be passed into playback');
  assert.strictEqual(pending.length,1,'the active Kitsu identity source should already be running concurrently');
  assert.ok(elapsed<100,'fast auto-selection should not wait for the pending identity requests');
  pending.forEach(function(task){
    task.resolve({ok:true,status:200,text:async function(){return JSON.stringify({results:[{id:61014,malId:59741,title:'Toaru Anbu no ITEM',provider:'Kitsu'}]});}});
  });
  await new Promise(function(resolve){setTimeout(resolve,20);});
  assert.strictEqual(calls.length,2,'a fast selected catalogue match must prevent a second alias-search round and cancel Kitsu');

  var kitsuPending=[];
  var kitsuFast=new Stream({workerBase:'https://worker.test',fetch:function(url){
    if(url.indexOf('/provider/anime-identity?')!==-1)return Promise.resolve({ok:true,status:200,text:async function(){return JSON.stringify({provider:'Kitsu',results:[{id:186742,anilistId:186742,malId:61014,title:'Toaru Anbu no ITEM',score:100,kitsuId:'12345',provider:'Kitsu'}]});}});
    if(url.indexOf('/provider/anime-search?')!==-1)return Promise.resolve({ok:true,status:200,text:async function(){return JSON.stringify({results:[]});}});
    return new Promise(function(resolve){kitsuPending.push({url:url,resolve:resolve});});
  }});
  var kitsuResult=await kitsuFast.search('Toaru Anbu no ITEM',{autoSelect:true});
  assert.strictEqual(kitsuResult.autoSelected,true,'an exact Kitsu identity with a canonical AniList ID should auto-select immediately');
  assert.strictEqual(kitsuResult.selected.id,186742,'the Kitsu match must preserve its canonical AniList ID');
  assert.strictEqual(kitsuResult.partial,true,'Kitsu fast selection must not wait for other identity sources');
  assert.strictEqual(kitsuPending.length,0,'Kitsu fast-selection should not wait for a parked second identity source');
  assert.strictEqual(kitsuResult.selected.provider,'Kitsu','the selected identity should retain its Kitsu provenance');
}


async function runProviderIdentityFastPathTests(){
  var context={window:{},URLSearchParams:URLSearchParams,encodeURIComponent:encodeURIComponent};
  vm.runInNewContext(stream,context);
  var Stream=context.window.YozoraStreamOrchestrator;
  var xanimeCalls=[],xanime=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    xanimeCalls.push(url);
    return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://cdn.example/xanime.m3u8'}]});}};
  }});
  xanime.select({id:123,malId:456,title:'Example Series',path:'/title/example-series',provider:'Xanime'});
  xanime.providerCursor=0;
  var xResult=await xanime.resolveAlternate();
  assert.strictEqual(xResult.provider,'Xanime','Xanime should resolve through its selected provider path');
  var xUrl=new URL(xanimeCalls[0]);
  assert.strictEqual(xUrl.pathname,'/provider/xanime');
  assert.strictEqual(xUrl.searchParams.get('seriesPath'),'/title/example-series','the known Xanime series path must be reused');

  var paradiseCalls=[],paradise=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    paradiseCalls.push(url);
    return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://cdn.example/paradise.m3u8'}]});}};
  }});
  paradise.select({id:123,malId:456,title:'Example Series',provider:'AnimeParadise',providerId:'anime-known-123'});
  paradise.providerCursor=4;
  var pResult=await paradise.resolveProvider('AnimeParadise','manual Lab identity test');
  assert.strictEqual(pResult.provider,'AnimeParadise','AnimeParadise should resolve through its selected provider identity');
  var pUrl=new URL(paradiseCalls[0]);
  assert.strictEqual(pUrl.pathname,'/provider/animeparadise');
  assert.strictEqual(pUrl.searchParams.get('providerId'),'anime-known-123','the known AnimeParadise provider ID must be reused');

  var mergedCalls=[],merged=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    mergedCalls.push(url);
    return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://cdn.example/paradise.m3u8'}]});}};
  }});
  merged.select({id:123,title:'Example Series',provider:'Kitsu',providerId:'kitsu-should-not-leak',
    providerIds:{kitsu:'kitsu-should-not-leak',animeparadise:'anime-canonical-456'}});
  merged.providerCursor=4;
  await merged.resolveProvider('AnimeParadise','manual Lab identity test');
  assert.strictEqual(new URL(mergedCalls[0]).searchParams.get('providerId'),'anime-canonical-456',
    'AnimeParadise must receive its own ID from merged provider identities, not the generic provider ID');

  var noParadiseCalls=[],noParadise=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    noParadiseCalls.push(url);
    return {ok:true,status:200,text:async function(){return JSON.stringify({found:true,available:true,sources:[{url:'https://cdn.example/paradise.m3u8'}]});}};
  }});
  noParadise.select({id:123,title:'Example Series',provider:'Kitsu',providerId:'kitsu-only'});
  noParadise.providerCursor=4;
  await noParadise.resolveProvider('AnimeParadise','manual Lab identity test');
  assert.strictEqual(new URL(noParadiseCalls[0]).searchParams.get('providerId'),'',
    'a non-AnimeParadise ID must never be sent as an AnimeParadise provider ID');

  var dunyaCalls=[],dunya=new Stream({workerBase:'https://worker.test',fetch:async function(url){
    dunyaCalls.push(url);
    if(url.indexOf('/provider/anime-identity?')!==-1)return {ok:true,status:200,text:async function(){return JSON.stringify({results:[{id:123,anilistId:123,malId:456,title:'Example Series'}]});}};
    return {ok:true,status:200,text:async function(){return JSON.stringify({provider:'AnimeDunya',found:true,available:true,sources:[{url:'https://cdn.example/dunya.m3u8',type:'hls'}]});}};
  }});
  dunya.select({id:123,title:'Example Series'});
  dunya.providerCursor=1;
  var dResult=await dunya.resolveAlternate();
  assert.strictEqual(dResult.provider,'AnimeDunya','AnimeDunya should be the third provider after MegaPlay and Xanime');
  var identityUrl=new URL(dunyaCalls[0]);
  var dunyaUrl=new URL(dunyaCalls[1]);
  assert.strictEqual(identityUrl.pathname,'/provider/anime-identity','AnimeDunya identity must be resolved by the shared Kitsu identity service');
  assert.strictEqual(dunyaUrl.pathname,'/provider/animedunya');
  assert.strictEqual(dunyaUrl.searchParams.get('malId'),'456','AnimeDunya receives the mapped MAL ID');
  assert.strictEqual(dunyaUrl.searchParams.has('anilistId'),false,'AniList ID must not be sent to the provider resolver');
}

runOrchestratorTests().then(runBilingualTitleTests).then(runProgressiveDiscoveryTests).then(runFastAutoSelectTests).then(runProviderIdentityFastPathTests).then(function(){process.stdout.write('✓ orchestrator guards unknown titles, empty results and selected identity handoff\\n');}).catch(function(error){process.stderr.write('✗ orchestrator tests\\n'+error.stack+'\\n');process.exitCode=1;});
