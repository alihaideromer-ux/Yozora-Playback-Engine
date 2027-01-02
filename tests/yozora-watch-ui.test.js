'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var source=fs.readFileSync(__dirname+'/../src/yozora-watch-ui.js','utf8');
var fixture=fs.readFileSync(__dirname+'/../examples/watch-runtime-host-fixture.html','utf8');
function makeNode(tag){
  return {
    tagName:tag,children:[],listeners:{},attributes:{},parentNode:null,textContent:'',className:'',value:'',disabled:false,
    appendChild:function(node){this.children.push(node);node.parentNode=this;return node;},
    removeChild:function(node){this.children=this.children.filter(function(item){return item!==node;});node.parentNode=null;return node;},
    addEventListener:function(name,fn){(this.listeners[name]||(this.listeners[name]=[])).push(fn);},
    removeEventListener:function(name,fn){this.listeners[name]=(this.listeners[name]||[]).filter(function(item){return item!==fn;});},
    setAttribute:function(name,value){this.attributes[name]=String(value);},
    get firstChild(){return this.children[0]||null;},
    querySelector:function(selector){
      if(selector==='.yz-watch__title')return find(this,function(node){return node.className==='yz-watch__title';});
      return null;
    }
  };
}
function find(node,predicate){
  if(predicate(node))return node;
  for(var i=0;i<node.children.length;i++){var found=find(node.children[i],predicate);if(found)return found;}
  return null;
}
function makeHarness(){
  var styleNodes=[];
  var doc={createElement:makeNode,head:makeNode('head'),getElementById:function(id){return styleNodes.find(function(node){return node.id===id;})||null;}};
  var append=doc.head.appendChild;
  doc.head.appendChild=function(node){styleNodes.push(node);return append.call(this,node);};
  var win={document:doc};
  var context={window:win,document:doc,Promise:Promise,String:String,Array:Array,Object:Object,Number:Number};
  vm.runInNewContext(source,context);
  var calls=[];
  var runtime={
    context:{media:{title:'Example Anime',episode:2,episodeTitle:'The Test'},playback:{mode:'sub'}},
    getRuntimeInfo:function(){return {runtimeVersion:'0.1.0',hostContractVersion:1,engineCompatibility:{min:'0.6.0',maxExclusive:'1.0.0'}};},
    stream:{providerOrder:['Xanime','MegaPlay'],retryLookup:function(){calls.push('retry');return Promise.resolve({});}},
    selected:null,
    getProviderOptions:function(){return this.stream.providerOrder.slice();},
    retryLookup:function(){calls.push('retry');return Promise.resolve({});},
    play:function(query){calls.push(['play',query]);return Promise.resolve({title:'Example Anime',provider:'Xanime',sourceCount:1,results:[{index:0,title:'Example Anime',provider:'Xanime',score:99}]});},
    selectResult:function(index){calls.push(['select',index]);this.selected={title:'Example Anime'};return {title:'Example Anime'};},
    resolve:function(){calls.push('resolve');return Promise.resolve({provider:'Xanime'});},
    resolveProvider:function(provider){calls.push(['provider',provider]);return Promise.resolve({provider:provider});},
    resolveNextProvider:function(){calls.push('next');return Promise.resolve({});},
    requestEpisodeNavigation:function(direction){calls.push(['navigate',direction]);},
    setMode:function(mode){this.context.playback.mode=mode;calls.push(['mode',mode]);return mode;}
  };
  return {UI:win.YozoraWatchUI,doc:doc,target:makeNode('target'),runtime:runtime,calls:calls};
}
function test(name,fn){try{fn();process.stdout.write('✓ '+name+'\n');}catch(error){process.stderr.write('✗ '+name+'\n'+error.stack+'\n');process.exitCode=1;}}
(async function(){
  test('watch UI parses as a classic browser script',function(){new vm.Script(source,{filename:'yozora-watch-ui.js'});});
  test('host fixture script parses and loads dependencies before the Runtime',function(){
    var inline=fixture.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
    assert.ok(inline,'fixture bootstrap script must exist');
    new vm.Script(inline[1],{filename:'watch-runtime-host-fixture.inline.js'});
    assert.ok(fixture.indexOf('src/yozora-watch-ui.js')<fixture.indexOf('src/yozora-watch-runtime.js'));
    assert.ok(fixture.indexOf('yozora-hls-proxy-staging.alihaideromer.workers.dev')>=0);
  });
  var h=makeHarness(),ui=new h.UI(h.runtime);
  ui.mount(h.target);
  assert.strictEqual(h.target.children.length,1);
  assert.ok(ui.playerTarget);
  assert.strictEqual(ui.searchInput.value,'Example Anime');
  assert.strictEqual(ui.providerSelect.children.length,3);
  assert.ok(h.doc.getElementById('yozora-watch-ui-styles'));
  assert.ok(ui.versionPanel,'version panel should be visible in the Runtime UI');
  assert.strictEqual(ui.versionSummary.textContent,'Runtime v0.1.0 · Direct');
  ui.setReleaseInfo({version:'0.1.0',channel:'staging',engineVersion:'0.6.0',hostContract:{min:1,max:1},engineCompatibility:{min:'0.6.0',maxExclusive:'1.0.0'},fallbackUsed:true,loaderVersion:'1.0.0'});
  assert.strictEqual(ui.versionSummary.textContent,'Runtime v0.1.0 · staging');
  assert.strictEqual(ui.versionDetails.children[5].children[1].textContent,'Last-known-good fallback');
  assert.strictEqual(ui.versionDetails.children[2].children[1].textContent,'v1 · compatible');
  ui.renderResults([{index:0,title:'Example Anime',provider:'Xanime',year:2026,format:'TV'}]);
  assert.strictEqual(ui.results.length,1);
  var fixedControlCount=ui.actionControls.length-1;
  ui.renderResults([{index:0,title:'Replacement Result',provider:'MegaPlay'}]);
  assert.strictEqual(ui.actionControls.length,fixedControlCount+1,'re-rendering results must not retain detached result controls');
  assert.strictEqual(ui.resultControls.length,1,'only current result controls should be tracked');
  assert.ok(ui.resultsNode.textContent!=='<script>');
  ui.setStatus('Searching','good');
  assert.strictEqual(ui.statusNode.textContent,'Searching');
  var pendingAction;
  h.runtime.play=function(query){h.calls.push(['play-busy',query]);return new Promise(function(resolve){pendingAction=resolve;});};
  var busySearch=ui.search();
  await Promise.resolve();
  assert.strictEqual(ui.busy,true);
  assert.strictEqual(ui.subButton.disabled,true,'mode changes must be disabled during an active operation');
  assert.strictEqual(ui.providerSelect.disabled,true,'provider changes must be disabled during an active operation');
  pendingAction({provider:'Xanime',sourceCount:1,results:[{index:0,title:'Example Anime',provider:'Xanime'}]});
  await busySearch;
  assert.strictEqual(ui.subButton.disabled,false);
  assert.strictEqual(ui.providerSelect.disabled,false);
  assert.deepStrictEqual(h.calls[0],['play-busy','Example Anime']);
  await ui.selectResult(0);
  assert.ok(h.calls.includes('resolve'));
  await ui.changeMode('dub');
  assert.ok(h.calls.some(function(item){return Array.isArray(item)&&item[0]==='mode'&&item[1]==='dub';}));
  ui.providerSelect.value='MegaPlay';await ui.chooseProvider();
  ui.navigate(-1);
  assert.ok(h.calls.some(function(item){return Array.isArray(item)&&item[0]==='navigate'&&item[1]===-1;}));
  ui.updateContext({media:{title:'Next Anime',episode:3,episodeTitle:'Next'},playback:{mode:'sub'}});
  assert.strictEqual(ui.searchInput.value,'Next Anime');
  var pendingResolve;
  h.runtime.play=function(query){h.calls.push(['play-pending',query]);return new Promise(function(resolve){pendingResolve=resolve;});};
  ui.searchInput.value='Old episode title';
  var staleSearch=ui.search();
  await Promise.resolve();
  ui.updateContext({media:{title:'New Episode',episode:4,episodeTitle:'Fresh context'},playback:{mode:'sub'}});
  pendingResolve({needsSelection:true,results:[{index:0,title:'Stale result',provider:'OldProvider'}]});
  await staleSearch;
  assert.strictEqual(ui.searchInput.value,'New Episode');
  assert.strictEqual(ui.results.length,0,'late results from the previous episode must not replace current results');
  assert.strictEqual(ui.statusNode.textContent,'Ready','late completion must not overwrite the new episode status');
  ui.destroy();
  assert.strictEqual(h.target.children.length,0);
  process.stdout.write('✓ watch UI mounts, renders, delegates controls and cleans up\n');
})().catch(function(error){process.stderr.write(error.stack+'\n');process.exitCode=1;});
