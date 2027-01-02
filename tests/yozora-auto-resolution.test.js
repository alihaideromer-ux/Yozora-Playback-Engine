'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var source=fs.readFileSync(__dirname+'/../src/yozora-stream.js','utf8');
var context={window:{},Promise:Promise,Date:Date,URLSearchParams:URLSearchParams,setTimeout:setTimeout,clearTimeout:clearTimeout};
vm.runInNewContext(source,context);
var Stream=context.window.YozoraStreamOrchestrator;
async function testAutomaticTitleToPlayback(){
  var calls=[],stream=new Stream({workerBase:'https://worker.example',storage:null});
  stream.search=async function(query,options){
    calls.push({stage:'discovery',query:query,autoSelect:options.autoSelect,waitForAll:options.waitForAll});
    this.selected={id:42,malId:24,title:'Example Anime',provider:'Xanime'};
    return {query:query,results:[this.selected],selected:this.selected,autoSelected:true};
  };
  stream.resolve=async function(options){
    calls.push({stage:'resolution',reason:options.reason});
    return {provider:'MegaPlay',sources:[{url:'https://media.example/master.m3u8'}]};
  };
  var result=await stream.play('Example Anime',{episode:3,season:2,mode:'dub'});
  assert.strictEqual(result.selected.title,'Example Anime');
  assert.strictEqual(result.provider,'MegaPlay');
  assert.strictEqual(result.sources.length,1);
  assert.strictEqual(stream.episode,3);
  assert.strictEqual(stream.season,2);
  assert.strictEqual(stream.mode,'dub');
  assert.deepStrictEqual(calls.map(function(item){return item.stage;}),['discovery','resolution']);
  assert.strictEqual(calls[0].autoSelect,true,'the shared path must request confidence-gated automatic identity selection');
  assert.strictEqual(calls[0].waitForAll,false,'the shared path should use the discovery fast path');
  assert.strictEqual(calls[1].reason,'automatic title-to-playback pipeline');
}
async function testAmbiguousIdentityStopsBeforeProviderResolution(){
  var stream=new Stream({workerBase:'https://worker.example',storage:null}),resolved=false;
  stream.search=async function(query,options){
    this.selected=null;
    return {query:query,results:[{title:'Example Anime',score:92},{title:'Example Anime 2',score:91}]};
  };
  stream.resolve=async function(){resolved=true;return {provider:'MegaPlay',sources:[]};};
  var result=await stream.play('Example Anime');
  assert.strictEqual(result.needsSelection,true);
  assert.strictEqual(result.results.length,2);
  assert.strictEqual(resolved,false,'ambiguous title identity must not start the wrong episode');
}
async function testInvalidTitleDoesNotSearch(){
  var stream=new Stream({workerBase:'https://worker.example',storage:null}),searched=false;
  stream.search=async function(){searched=true;return {results:[]};};
  var result=await stream.play('Unknown anime');
  assert.ok(result.error);
  assert.strictEqual(searched,false);
}
(async function(){
  new vm.Script(source,{filename:'yozora-stream.js'});
  await testAutomaticTitleToPlayback();
  await testAmbiguousIdentityStopsBeforeProviderResolution();
  await testInvalidTitleDoesNotSearch();
  process.stdout.write('Automatic title-to-playback pipeline tests passed.\\n');
})().catch(function(error){process.stderr.write((error.stack||String(error))+'\\n');process.exitCode=1;});
