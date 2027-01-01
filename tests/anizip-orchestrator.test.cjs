'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var source=fs.readFileSync(__dirname+'/../src/yozora-stream.js','utf8');

function makeStream(options){
  var context={window:{},URLSearchParams:URLSearchParams,URL:URL,AbortController:AbortController,setTimeout:setTimeout,clearTimeout:clearTimeout,console:console,Date:Date};
  vm.runInNewContext(source,context);
  return new context.window.YozoraStreamOrchestrator(options);
}
function response(payload){
  return {ok:true,status:200,text:async function(){return JSON.stringify(payload);}};
}

async function run(){
  var identityCalls=[],workerCalls=[],selectedUpdates=[];
  var stream=makeStream({
    workerBase:'https://worker.test',
    storage:null,
    restoreSession:false,
    identityResolver:{resolveByAniListId:async function(id){
      identityCalls.push(id);
      return {anilistId:id,malId:5114,ids:{anilist_id:id,mal_id:5114,anidb_id:23,kitsu_id:11,imdb_id:'tt0120737'},
        titles:{en:'Example Anime',ja:'例のアニメ'},episodes:{'1':{title:'Episode One'},'2':{title:'Episode Two'}}};
    }},
    onSelected:function(item){selectedUpdates.push(item);},
    fetch:async function(url){
      var parsed=new URL(url);workerCalls.push(parsed);
      if(parsed.pathname==='/provider/megaplay'){
        assert.strictEqual(parsed.searchParams.get('anilistId'),'154587');
        assert.strictEqual(parsed.searchParams.get('malId'),'5114','AniZip MAL mapping must reach the existing MegaPlay Worker contract');
        assert.strictEqual(parsed.searchParams.get('ep'),'2','AniZip episode metadata must not replace the selected episode number');
        return response({provider:'MegaPlay',found:true,available:true,sources:[{url:'https://media.test/master.m3u8'}]});
      }
      throw new Error('Unexpected Worker request '+parsed.pathname);
    }
  });
  stream.episode=2;
  stream.select({id:154587,title:'Example Anime',providerIds:{animegg:'example-series'}});
  var result=await stream.resolveNextProvider('AniZip contract test');
  assert.strictEqual(result.provider,'MegaPlay');
  assert.deepStrictEqual(identityCalls,[154587]);
  assert.strictEqual(stream.selected.malId,5114);
  assert.strictEqual(stream.selected.externalIds.anidb_id,23);
  assert.strictEqual(stream.selected.externalIds.imdb_id,'tt0120737');
  assert.ok(stream.selected.aliases.indexOf('Example Anime')!==-1);
  assert.ok(stream.selected.aliases.indexOf('例のアニメ')!==-1);
  assert.strictEqual(stream.selected.identity.episodes['2'].title,'Episode Two');
  assert.strictEqual(workerCalls.length,1);
  assert.ok(selectedUpdates.length>=2,'selection UI should receive the enriched identity');

  var failureCalls=0,gracefulWorkerCalls=[];
  var graceful=makeStream({
    workerBase:'https://worker.test',storage:null,restoreSession:false,
    identityResolver:{resolveByAniListId:async function(){failureCalls++;throw new Error('AniZip offline');}},
    fetch:async function(url){
      var parsed=new URL(url);gracefulWorkerCalls.push(parsed);
      if(parsed.pathname==='/provider/megaplay'){
        assert.strictEqual(parsed.searchParams.get('malId'),'','failed enrichment must preserve the original identity');
        return response({provider:'MegaPlay',found:true,available:true,sources:[{url:'https://media.test/fallback.m3u8'}]});
      }
      throw new Error('Unexpected Worker request '+parsed.pathname);
    }
  });
  graceful.select({id:21,title:'Fallback Anime'});
  var gracefulResult=await graceful.resolveNextProvider('AniZip failure test');
  assert.strictEqual(gracefulResult.provider,'MegaPlay');
  assert.strictEqual(failureCalls,1);
  assert.strictEqual(graceful.selected.aniZipStatus,'unavailable');

  var disabledCalls=0,disabledWorkerCalls=[];
  var disabled=makeStream({
    workerBase:'https://worker.test',storage:null,restoreSession:false,aniZip:false,
    identityResolver:{resolveByAniListId:async function(){disabledCalls++;throw new Error('must not run');}},
    fetch:async function(url){
      var parsed=new URL(url);disabledWorkerCalls.push(parsed);
      return response({provider:'MegaPlay',found:true,available:true,sources:[{url:'https://media.test/disabled.m3u8'}]});
    }
  });
  disabled.select({id:21,title:'AniZip Disabled'});
  await disabled.resolveNextProvider('opt-out test');
  assert.strictEqual(disabledCalls,0);
  assert.strictEqual(disabledWorkerCalls[0].searchParams.get('malId'),'');
  process.stdout.write('✓ AniZip enriches only the compatible MAL identity and preserves provider-specific IDs and episode selection\n');
  process.stdout.write('✓ AniZip failures and opt-out preserve the existing provider resolution path\n');
}
run().catch(function(error){console.error(error.stack||error);process.exitCode=1;});
