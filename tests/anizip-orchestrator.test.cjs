'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var source=fs.readFileSync(__dirname+'/../src/yozora-stream.js','utf8');
var identitySource=fs.readFileSync(__dirname+'/../src/identity/anizip-resolver.js','utf8');

function makeStream(options){
  var TestAbortController=function(){this.signal={aborted:false};this.abort=function(){this.signal.aborted=true;};};
  var context={window:{},URLSearchParams:URLSearchParams,URL:URL,AbortController:TestAbortController,setTimeout:setTimeout,clearTimeout:clearTimeout,console:console,Date:Date};
  vm.runInNewContext(identitySource,context);
  vm.runInNewContext(source,context);
  return new context.window.YozoraStreamOrchestrator(options);
}
function response(payload){
  return {ok:true,status:200,text:async function(){return JSON.stringify(payload);}};
}

async function testDiscoveryIdentity(){
  var calls=[];
  var stream=makeStream({
    workerBase:'https://worker.test',storage:null,restoreSession:false,
    aniZip:false,
    fetch:async function(url){
      var parsed=new URL(url);calls.push(parsed.pathname);
      if(parsed.pathname==='/provider/anime-search'){
        return response({results:[{title:'One Piece',anilistId:21,malId:21,ids:{anidb_id:23},providerId:'xanime-one-piece',path:'/one-piece'}]});
      }
      if(parsed.pathname==='/provider/animegg-search')return response({results:[{title:'One Piece',anilistId:21,malId:21,providerId:'animegg-one-piece'}]});
      if(parsed.pathname==='/provider/anizone-search')return response({results:[]});
      if(parsed.pathname==='/provider/animeparadise-search')return response({results:[]});
      if(parsed.pathname==='/provider/anime-identity')return response({results:[]});
      if(parsed.pathname==='/provider/anilist-search')return response({results:[]});
      return response({results:[]});
    }
  });
  var result=await stream.search('One Piece');
  assert.ok(result.results.length,'discovery should return the catalogue candidate');
  var candidate=result.results[0];
  assert.strictEqual(candidate.id,21);
  assert.strictEqual(candidate.externalIds.anidb_id,23,'discovery should retain external IDs returned by a source');
  assert.strictEqual(candidate.providerIds.xanime,'xanime-one-piece');
  assert.strictEqual(candidate.providerIds.animegg,'animegg-one-piece','merged provider identities should accumulate');
  assert.ok(candidate.identity&&candidate.identity.canonical,'discovery candidates should carry a provisional canonical record');
  assert.strictEqual(candidate.identity.canonical.canonicalId,'anilist:21');
  assert.ok(candidate.identity.canonical.aliases.indexOf('One Piece')!==-1);
  assert.strictEqual(candidate.identity.canonical.provenance.source,'title-discovery');
  var discoveredIdentity=stream.getCanonicalIdentity(candidate);
  assert.strictEqual(discoveredIdentity.canonicalId,'anilist:21','catalogue consumers should be able to read identity before selection');
  assert.strictEqual(discoveredIdentity.ids.anidb_id,23);
  assert.strictEqual(stream.getProviderIdentity('Xanime',candidate).ready,true,'provider projection should work directly from a discovery candidate');
  stream.select(candidate);
  assert.strictEqual(stream.getCanonicalIdentity().canonicalId,'anilist:21','the selected watch-page handoff should retain the same canonical identity');
  assert.strictEqual(stream.getProviderIdentity('Xanime').identity.providerId,'xanime-one-piece');
}
async function run(){
  await testDiscoveryIdentity();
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

  assert.strictEqual(stream.selected.providerIds.animegg,'example-series','AniZip must not overwrite provider-specific IDs');
  assert.strictEqual(workerCalls[0].searchParams.has('anidb_id'),false,'unsupported AniDB fields must not leak into the MegaPlay contract');
  assert.strictEqual(workerCalls[0].searchParams.has('imdb_id'),false,'unsupported IMDb fields must not leak into the MegaPlay contract');

  var animeDunyaCalls=[];
  var animeDunya=makeStream({
    workerBase:'https://worker.test',storage:null,restoreSession:false,
    identityResolver:{resolveByAniListId:async function(id){return {anilistId:id,malId:5114,ids:{anilist_id:id,mal_id:5114,anidb_id:23},titles:{en:'AnimeDunya Test'},episodes:{}};}},
    fetch:async function(url){
      var parsed=new URL(url);animeDunyaCalls.push(parsed);
      if(parsed.pathname==='/provider/megaplay')return response({provider:'MegaPlay',found:false,available:false,message:'No MegaPlay episode mapping.'});
      if(parsed.pathname==='/provider/xanime')return response({provider:'Xanime',found:false,sources:[],message:'No Xanime episode mapping.'});
      if(parsed.pathname==='/provider/animedunya'){
        assert.strictEqual(parsed.searchParams.get('malId'),'5114','AniZip MAL mapping must reach the existing AnimeDunya Worker contract');
        assert.strictEqual(parsed.searchParams.get('ep'),'1');
        return response({provider:'AnimeDunya',found:true,available:true,sources:[{url:'https://media.test/animedunya.m3u8'}]});
      }
      throw new Error('Unexpected Worker request '+parsed.pathname);
    }
  });
  animeDunya.select({id:166240,title:'AnimeDunya Test'});
  var animeDunyaResult=await animeDunya.resolveNextProvider('AnimeDunya MAL contract test');
  assert.strictEqual(animeDunyaResult.provider,'AnimeDunya');
  assert.deepStrictEqual(animeDunyaCalls.map(function(url){return url.pathname;}),['/provider/megaplay','/provider/xanime','/provider/animedunya']);

  var existingMalCalls=0;
  var existingMal=makeStream({
    workerBase:'https://worker.test',storage:null,restoreSession:false,
    identityResolver:{resolveByAniListId:async function(){existingMalCalls++;return {malId:0,ids:{anilist_id:21,mal_id:21,anidb_id:23},titles:{en:'Existing MAL Identity'},episodes:{}};}},
    fetch:async function(url){return response({provider:'MegaPlay',found:true,available:true,sources:[{url:'https://media.test/existing-mal.m3u8'}]});}
  });
  existingMal.select({id:21,malId:21,title:'Existing MAL Identity'});
  await existingMal.resolveNextProvider('existing MAL test');
  assert.strictEqual(existingMalCalls,1,'AniZip should complete the cross-database identity even when MAL is already known');
  assert.strictEqual(existingMal.selected.malId,21,'an existing MAL ID must survive when AniZip has no MAL mapping');
  assert.ok(existingMal.selected.identity,'the full AniZip identity should be attached when MAL already exists');
  var exposedIdentity=existingMal.getCanonicalIdentity();
  assert.strictEqual(exposedIdentity.canonicalId,'anilist:21');
  assert.strictEqual(exposedIdentity.ids.anidb_id,23);
  assert.ok(existingMal.getProviderIdentity('AnimeDunya').ready,'provider projections should consume the exposed canonical identity');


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
  var sessionData={};
  var sessionStorage={
    getItem:function(key){return Object.prototype.hasOwnProperty.call(sessionData,key)?sessionData[key]:null;},
    setItem:function(key,value){sessionData[key]=value;},
    removeItem:function(key){delete sessionData[key];}
  };
  var sessionWriter=makeStream({workerBase:'https://worker.test',storage:sessionStorage,restoreSession:false,fetch:async function(){return response({});}});
  sessionWriter.select({id:21,malId:21,title:'One Piece',providerIds:{animegg:'one-piece-series'},aliases:['ワンピース']});
  sessionWriter.selected.externalIds={anilist_id:21,mal_id:21,anidb_id:23};
  sessionWriter.selected.identity={source:'AniZip',anilistId:21,malId:21,ids:{anilist_id:21,mal_id:21,anidb_id:23},titles:{en:'One Piece',ja:'ワンピース'},episodes:{'1':{title:'Romance Dawn'}},canonical:{schemaVersion:1,canonicalId:'anilist:21',ids:{anilist_id:21,mal_id:21,anidb_id:23}}};
  sessionWriter.selected.aniZipStatus='resolved';
  sessionWriter.saveSession('MegaPlay');
  var restoredStream=makeStream({
    workerBase:'https://worker.test',storage:sessionStorage,
    identityResolver:{resolveByAniListId:async function(){throw new Error('restored canonical identity should not need another AniZip lookup');}},
    fetch:async function(url){
      var parsed=new URL(url);
      if(parsed.pathname==='/provider/megaplay'){
        assert.strictEqual(parsed.searchParams.get('malId'),'21');
        return response({provider:'MegaPlay',found:true,available:true,sources:[{url:'https://media.test/restored.m3u8'}]});
      }
      throw new Error('Unexpected restored-session request '+parsed.pathname);
    }
  });
  var restored=await restoredStream.restoreSession();
  assert.strictEqual(restored.restored,true);
  assert.strictEqual(restoredStream.selected.aniZipStatus,'resolved');
  assert.strictEqual(restoredStream.selected.identity.canonical.canonicalId,'anilist:21');
  assert.strictEqual(restoredStream.selected.externalIds.anidb_id,23);
  assert.ok(restoredStream.selected.aliases.indexOf('ワンピース')!==-1);
  assert.strictEqual(restoredStream.selected.providerIds.animegg,'one-piece-series');

  process.stdout.write('✓ AniZip enriches the full identity even when MAL is already known, while preserving provider-specific IDs and episode selection\n');
  process.stdout.write('✓ AniZip failures and opt-out preserve the existing provider resolution path\n');
}
run().catch(function(error){console.error(error.stack||error);process.exitCode=1;});
