'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var source=fs.readFileSync(__dirname+'/../src/yozora-playback.js','utf8');
var context={console:console,document:{createElement:function(){return {className:'',attrs:{},parentNode:null,innerHTML:'',setAttribute:function(k,v){this.attrs[k]=v;}};}}};context.window=context;
vm.runInNewContext(source,context);
var YozoraPlayback=context.YozoraPlayback;
function test(name,fn){try{fn();process.stdout.write('✓ '+name+'\\n');}catch(error){process.stderr.write('✗ '+name+'\\n'+error.stack+'\\n');process.exitCode=1;}}
function makePlayer(source,currentTime){
  var events=[];
  var player=new YozoraPlayback({onEvent:function(type,detail){events.push({type:type,detail:detail});}});
  player.engine={source:source,sequence:1};
  player.video={currentTime:currentTime};
  player.skipButton={hidden:true,attrs:{},textContent:'',setAttribute:function(k,v){this.attrs[k]=v;},getAttribute:function(k){return this.attrs[k]||null;},removeAttribute:function(k){delete this.attrs[k];}};
  player.events=events;
  return player;
}
test('normalizes decimal clock timestamps and interval formats',function(){
  var player=makePlayer({},0);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(player.normalizeSkipInterval(['00:01:02.5','00:02:10']))),{start:62.5,end:130});
  assert.deepStrictEqual(JSON.parse(JSON.stringify(player.normalizeSkipInterval({start:75,end:110}))),{start:75,end:110});
  assert.strictEqual(player.normalizeSkipInterval([0,0]),null);
});
test('shows intro and outro overlays only inside their timing windows',function(){
  var player=makePlayer({intro:[10,90],outro:{start:1200,end:1250}},30);
  player.refreshSkipControls(false);
  assert.strictEqual(player.skipButton.hidden,false);
  assert.strictEqual(player.skipButton.textContent,'Skip Intro');
  player.video.currentTime=100;player.refreshSkipControls(false);
  assert.strictEqual(player.skipButton.hidden,true);
  player.video.currentTime=1210;player.refreshSkipControls(false);
  assert.strictEqual(player.skipButton.textContent,'Skip Outro');
});
test('reads provider timing from nested skip_data',function(){
  var player=makePlayer({skip_data:{intro:['00:01:02.5','00:02:10']}},70);
  player.refreshSkipControls(false);
  assert.strictEqual(player.skipButton.hidden,false);
  assert.strictEqual(player.skipButton.textContent,'Skip Intro');
});
test('seeks to the interval end and emits skip-applied',function(){
  var player=makePlayer({intro:[10,90]},30);
  player.skipButton.hidden=false;player.skipButton.setAttribute('data-kind','intro');
  assert.strictEqual(player.applySkip(),true);
  assert.strictEqual(player.video.currentTime,90);
  assert.strictEqual(player.events[0].type,'skip-applied');
  assert.strictEqual(player.events[0].detail.kind,'intro');
});
test('failed seeks do not mark an interval as skipped',function(){
  var player=makePlayer({intro:[10,90]},30);
  Object.defineProperty(player.video,'currentTime',{get:function(){return 30;},set:function(){throw new Error('seek failed');}});
  player.skipButton.hidden=false;player.skipButton.setAttribute('data-kind','intro');
  assert.strictEqual(player.applySkip(),false);
  assert.strictEqual(player.skipApplied.intro,undefined);
  assert.strictEqual(player.events[0].type,'skip-error');
});
test('a new source sequence resets the per-source skip state',function(){
  var player=makePlayer({intro:[10,90]},30);
  player.skipApplied.intro=true;
  player.engine.sequence=2;
  player.refreshSkipControls(false);
  assert.strictEqual(player.skipApplied.intro,undefined);
  assert.strictEqual(player.skipButton.hidden,false);
});

test('renders intro and outro ranges as timeline markers using media duration',function(){
  var player=makePlayer({intro:[60,120],outro:[1380,1440]},90);
  var track={children:[],getBoundingClientRect:function(){return {width:500};},appendChild:function(node){node.parentNode=this;this.children.push(node);},removeChild:function(node){this.children=this.children.filter(function(item){return item!==node;});node.parentNode=null;}};
  player.video.duration=1500;
  player.art={query:function(selector){return selector==='.art-progress'?track:null;}};
  assert.strictEqual(player.refreshSkipTimeline(),true);
  assert.strictEqual(track.children.length,1);
  assert.ok(track.children[0].innerHTML.indexOf('left:4%;width:4%')!==-1,'intro marker should map 60–120 seconds to 4–8%');
  assert.ok(track.children[0].innerHTML.indexOf('left:92%;width:4%')!==-1,'outro marker should map 1380–1440 seconds to 92–96%');
});

test('falls back to the actual player DOM when ArtPlayer query helper misses the progress track',function(){
  var player=makePlayer({intro:[60,120]},90);
  var track={children:[],getBoundingClientRect:function(){return {width:480};},appendChild:function(node){node.parentNode=this;this.children.push(node);},removeChild:function(node){this.children=this.children.filter(function(item){return item!==node;});node.parentNode=null;}};
  player.video.duration=1500;
  player.art={query:function(){return null;}};
  player.screen={querySelector:function(selector){return selector==='.art-progress'?track:null;}};
  assert.strictEqual(player.findSkipTimelineTrack(),track);
  assert.strictEqual(player.refreshSkipTimeline(),true);
  assert.ok(track.children[0].innerHTML.indexOf('data-kind="intro"')!==-1);
});
test('prefers the inner seek track over the taller progress control wrapper',function(){
  var player=makePlayer({intro:[60,120]},90);
  var wrapper={getBoundingClientRect:function(){return {width:500};}};
  var track={getBoundingClientRect:function(){return {width:480};}};
  player.art={template:{$progress:wrapper},query:function(selector){return selector==='.art-control-progress .art-progress'?track:null;}};
  assert.strictEqual(player.findSkipTimelineTrack(),track,'markers should attach to the visible seek line, not its outer control wrapper');
});
test('fills the visible seek track with translucent intro and outro markers',function(){
  assert.ok(source.indexOf('track.appendChild(this.skipTimeline)')!==-1,'marker layer should be a direct child of the visible seek track');
  assert.ok(source.indexOf('.yozora-playback__timeline-marker{position:absolute;top:50%;bottom:auto;height:3px;')!==-1,'markers should be a thin 3px band centered on the seek track');
  assert.ok(source.indexOf('opacity:.48')!==-1,'timeline markers should use reduced opacity');
});
