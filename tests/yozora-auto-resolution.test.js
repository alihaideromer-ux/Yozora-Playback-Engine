'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var source=fs.readFileSync(__dirname+'/../src/yozora-stream.js','utf8');
var AbortControllerImpl=typeof AbortController==='function'?AbortController:function(){
 var listeners=[];
 this.signal={aborted:false,addEventListener:function(type,listener){if(type==='abort')listeners.push(listener);},
  removeEventListener:function(type,listener){if(type==='abort')listeners=listeners.filter(function(item){return item!==listener;});}};
 this.abort=function(){if(this.signal.aborted)return;this.signal.aborted=true;listeners.slice().forEach(function(listener){listener();});};
};
var context={window:{},Promise:Promise,Date:Date,URLSearchParams:URLSearchParams,AbortController:AbortControllerImpl,setTimeout:setTimeout,clearTimeout:clearTimeout};
vm.runInNewContext(source,context);
var Stream=context.window.YozoraStreamOrchestrator;
async function run(){
 var stream=new Stream({workerBase:'https://worker.example',storage:null}),calls=[];
 stream.search=async function(query,options){calls.push(['search',query,options.autoSelect,options.waitForAll]);this.selected={title:'Automatic Test',id:42};return {results:[this.selected],selected:this.selected,autoSelected:true};};
 stream.resolve=async function(options){calls.push(['resolve',options.reason]);return {provider:'MegaPlay',sources:[{url:'https://media.example/episode.m3u8'}]};};
 var result=await stream.play('Automatic Test',{episode:4,mode:'dub'});
 assert.strictEqual(result.provider,'MegaPlay');
 assert.strictEqual(result.sources.length,1);
 assert.strictEqual(stream.episode,4);
 assert.strictEqual(stream.mode,'dub');
 assert.deepStrictEqual(calls,[['search','Automatic Test',true,false],['resolve','automatic title-to-playback pipeline']]);
 var ambiguous=new Stream({workerBase:'https://worker.example',storage:null}),resolved=false;
 ambiguous.search=async function(query){this.selected=null;return {results:[{title:'A',score:92},{title:'B',score:91}]};};
 ambiguous.resolve=async function(){resolved=true;return {};};
 var pending=await ambiguous.play('Ambiguous Title');
 assert.strictEqual(pending.needsSelection,true);
 assert.strictEqual(resolved,false);
 var exact=new Stream({workerBase:'https://worker.example',storage:null}),states=[],exactResolved=false;
 exact.onState=function(message){states.push(message);};
 exact.select=function(item){this.selected=item;};
 exact.search=async function(){return {results:[{title:'One Piece',score:92},{title:'One Piece: Episode of East Blue',score:91}]};};
 exact.resolve=async function(){exactResolved=true;return {provider:'MegaPlay',sources:[{url:'https://media.example/episode.m3u8'}]};};
 var exactResult=await exact.play('One Piece',{exactTitleMatch:true,season:1,episode:1});
 assert.strictEqual(exactResult.provider,'MegaPlay');
 assert.strictEqual(exact.selected.title,'One Piece');
 assert.strictEqual(exactResolved,true);
 assert.ok(!states.some(function(message){return /needs confirmation|choose the correct match/i.test(message);}),
  'an exact quick-title match must be selected before any confirmation state is emitted');
 var playerPage=fs.readFileSync(__dirname+'/../preview/player-only.html','utf8');
 assert.ok(playerPage.includes('stream.play(query,{provider:$('),'homepage searches must use the shared engine pipeline');
 assert.ok(!playerPage.includes('quickAutoResolve'),'homepage must not keep a separate first-result auto-resolution path');
 assert.ok(playerPage.includes('exactTitleMatch:true'),'quick titles must request exact-match selection inside the shared engine');
 var discoveryCalls=[],discoveryLogs=[];
 var efficient=new Stream({workerBase:'https://worker.example',storage:null,fetch:async function(url){
  discoveryCalls.push(new URL(url).pathname);
  var item={title:'One Piece',id:21,score:100};
  return {status:200,ok:true,text:async function(){return JSON.stringify({results:[item]});}};
 }});
 efficient.onLog=function(message){discoveryLogs.push(message);};
 var discoveryResult=await efficient.search('One Piece',{provider:'All',autoSelect:true,waitForAll:true});
 assert.strictEqual(discoveryResult.results.length,1,'matching Xanime and Kitsu identities should deduplicate');
 assert.deepStrictEqual(discoveryCalls.sort(),['/provider/anime-identity','/provider/anime-search'].sort(),
  'automatic discovery must call only Xanime catalogue and Kitsu identity; blocked AniList must not be requested');
 assert.ok(discoveryLogs.some(function(message){return message.indexOf('parallel lookup across 2 sources (Xanime, Kitsu)')!==-1;}),
  'discovery diagnostics must report the actual source count and names');
 assert.ok(!discoveryLogs.some(function(message){return /AniList/.test(message);}),
  'automatic discovery must not log a parked AniList request');
 var quickLogs=[],identityAborted=false,quick=new Stream({workerBase:'https://worker.example',storage:null,fetch:async function(url,options){
  var path=new URL(url).pathname;
  if(path==='/provider/anime-search')return {status:200,ok:true,text:async function(){return JSON.stringify({results:[{title:'One Piece',anilistId:21,score:100}]});}};
  if(path==='/provider/anime-identity')return new Promise(function(resolve,reject){
   options.signal.addEventListener('abort',function(){identityAborted=true;var error=new Error('aborted');error.name='AbortError';reject(error);},{once:true});
  });
  throw new Error('Unexpected request '+path);
 }});
 quick.onLog=function(message){quickLogs.push(message);};
 quick.resolve=async function(){return {provider:'MegaPlay',sources:[{url:'https://media.example/episode.m3u8'}]};};
 var quickResult=await Promise.race([quick.play('One Piece',{exactTitleMatch:true,episode:1}),new Promise(function(resolve,reject){setTimeout(function(){reject(new Error('Exact quick-title path waited for the slower discovery source.'));},1200);})]);
 assert.strictEqual(quickResult.provider,'MegaPlay','an exact quick-title match should start playback as soon as it is found');
 assert.strictEqual(quick.selected.title,'One Piece');
 assert.strictEqual(identityAborted,true,'the remaining identity request should be cancelled after exact quick-title selection');
 assert.ok(quickLogs.some(function(message){return /Fast-path auto-selection/.test(message);}));
 var rezeroQueries=[],rezeroIdentity={id:21355,anilistId:21355,malId:31240,title:'Re:Zero − Starting Life in Another World',romaji:'Re:Zero kara Hajimeru Isekai Seikatsu',english:'Re:Zero − Starting Life in Another World',score:72,provider:'Kitsu'};
 var rezeroItems=[rezeroIdentity,
  {id:39587,anilistId:39587,title:'Re:Zero − Starting Life in Another World 2nd Season',romaji:'Re:Zero kara Hajimeru Isekai Seikatsu 2nd Season',score:72,provider:'Kitsu'},
  {id:42203,anilistId:42203,title:'Re:Zero − Starting Life in Another World: Memory Snow',romaji:'Re:Zero kara Hajimeru Isekai Seikatsu: Memory Snow',score:70,provider:'Kitsu'},
  {id:38414,anilistId:38414,title:'Re:Zero − Starting Life in Another World: The Frozen Bond',romaji:'Re:Zero kara Hajimeru Isekai Seikatsu: Hyouketsu no Kizuna',score:70,provider:'Kitsu'},
  {id:54857,anilistId:54857,title:'Re:Zero − Starting Life in Another World 3rd Season',romaji:'Re:Zero kara Hajimeru Isekai Seikatsu 3rd Season',score:70,provider:'Kitsu'},
  {id:100000,anilistId:100000,title:'Re:Zero related special',romaji:'Re:Zero related special',score:60,provider:'Kitsu'}];
 var rezero=new Stream({workerBase:'https://worker.example',storage:null,fetch:async function(url){
  var parsed=new URL(url);rezeroQueries.push(parsed.searchParams.get('q')||'');
  if(parsed.pathname==='/provider/anime-search')return {status:200,ok:true,text:async function(){return JSON.stringify({results:[]});}};
  if(parsed.pathname==='/provider/anime-identity')return {status:200,ok:true,text:async function(){return JSON.stringify({provider:'Kitsu',results:rezeroItems});}};
  throw new Error('Unexpected Re:Zero request '+parsed.pathname);
 }});
 rezero.resolve=async function(){return {provider:'MegaPlay',sources:[{url:'https://media.example/rezero.m3u8'}]};};
 var rezeroResult=await rezero.play('Re:Zero kara Hajimeru Isekai Seikatsu',{exactTitleMatch:true,episode:1});
 assert.strictEqual(rezeroResult.needsSelection,undefined,'an exact romaji alias should not leave title selection pending');
 assert.strictEqual(rezeroResult.selected.id,21355,'the unique exact alias should select the matching canonical anime identity');
 assert.strictEqual(rezeroResult.provider,'MegaPlay','the selected alias identity should continue through shared provider resolution');
 assert.ok(rezeroResult.discovery.results[0].aliases.indexOf('Re:Zero kara Hajimeru Isekai Seikatsu')!==-1,
  'the canonical candidate should retain its romanized title alias');
 assert.ok(rezeroQueries.indexOf('Re:Zero kara Hajimeru Isekai Seikatsu')!==-1,
  'Kitsu alternate-title variants should be sent back through the catalogue search when no exact catalogue identity exists');
 var attemptProbe=new Stream({workerBase:'https://worker.example',storage:null});
 assert.strictEqual(attemptProbe.getAutomaticProviderAttempt('MegaPlay'),'1/4',
  'provider attempt diagnostics should count only the four active automatic providers, not parked providers');
 console.log('Homepage automatic playback pipeline tests passed.');
}
run().catch(function(error){console.error(error.stack||error);process.exitCode=1;});
