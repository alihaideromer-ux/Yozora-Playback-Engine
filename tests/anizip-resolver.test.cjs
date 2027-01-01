'use strict';
var assert=require('assert');
var Resolver=require('../src/identity/anizip-resolver.js').AniZipIdentityResolver;

async function run(){
  var requested='';
  var resolver=new Resolver({fetch:async function(url,options){
    requested=url;
    assert.strictEqual(options.method,'GET');
    return {ok:true,status:200,json:async function(){return {
      mappings:{anilist_id:21,mal_id:21,anidb_id:23,kitsu_id:11,thetvdb_id:1234,imdb_id:'tt0120737'},
      titles:{en:'Example Anime',ja:'例'},
      episodes:{'1':{title:'Episode 1'},'2':{title:'Episode 2'}}
    };}};
  }});
  var result=await resolver.resolveByAniListId(21);
  assert.ok(/anilist_id=21$/.test(requested),'lookup should query the requested AniList ID');
  assert.strictEqual(result.anilistId,21);
  assert.strictEqual(result.malId,21);
  assert.strictEqual(result.ids.anidb_id,23);
  assert.strictEqual(result.ids.imdb_id,'tt0120737');
  assert.strictEqual(result.titles.en,'Example Anime');
  assert.strictEqual(Object.keys(result.episodes).length,2);
  assert.ok(result.raw,'raw AniZip response should remain available');

  var noMapping=new Resolver({fetch:async function(){return {ok:true,status:200,json:async function(){return {mappings:{}};}};}});
  await assert.rejects(noMapping.resolveByAniListId(21),/no cross-database identifiers/);

  var badShape=new Resolver({fetch:async function(){return {ok:true,status:200,json:async function(){return {results:[]};}};}});
  await assert.rejects(badShape.resolveByAniListId(21),/invalid mapping response/);

  var httpError=new Resolver({fetch:async function(){return {ok:false,status:503};}});
  await assert.rejects(httpError.resolveByAniListId(21),/HTTP 503/);

  var invalidId=new Resolver({fetch:async function(){throw new Error('fetch should not run');}});
  await assert.rejects(invalidId.resolveByAniListId(0),/positive AniList ID/);

  process.stdout.write('✓ AniZip identity resolver maps canonical IDs and preserves title/episode metadata\\n');
  process.stdout.write('✓ AniZip identity resolver rejects invalid IDs, empty mappings, invalid payloads and HTTP errors\\n');
}
run().catch(function(error){console.error(error.stack||error);process.exitCode=1;});
