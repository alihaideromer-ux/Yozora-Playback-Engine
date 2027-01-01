'use strict';
var assert=require('assert');
var Resolver=require('../src/identity/anizip-resolver.js').AniZipIdentityResolver;

async function run(){
  var requested='',fetchCount=0,clock=1000,store={value:'',getItem:function(){return this.value;},setItem:function(key,value){this.value=value;}};
  var resolver=new Resolver({now:function(){return clock;},storage:store,fetch:async function(url,options){
    fetchCount++;requested=url;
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
  var cached=await resolver.resolveByAniListId(21);
  assert.strictEqual(fetchCount,1,'repeat identity lookups should use cache');
  assert.strictEqual(cached.malId,21);
  assert.strictEqual(resolver.getCacheStats().entries,1);
  var restored=new Resolver({now:function(){return clock;},storage:store,fetch:async function(){throw new Error('persistent cache should avoid network');}});
  var persisted=await restored.resolveByAniListId(21);
  assert.strictEqual(persisted.ids.anidb_id,23,'identity cache should survive resolver recreation');
  var parallelCount=0;
  var parallel=new Resolver({fetch:async function(){parallelCount++;await new Promise(function(resolve){setTimeout(resolve,5);});return {ok:true,status:200,json:async function(){return {mappings:{anilist_id:22,mal_id:22}};}};}});
  await Promise.all([parallel.resolveByAniListId(22),parallel.resolveByAniListId(22)]);
  assert.strictEqual(parallelCount,1,'concurrent requests for one identity should be deduplicated');
  clock+=25*60*60*1000;
  var expired=new Resolver({now:function(){return clock;},storage:store,fetch:async function(){return {ok:true,status:200,json:async function(){return {mappings:{anilist_id:21,mal_id:99}};}};}});
  var refreshed=await expired.resolveByAniListId(21);
  assert.strictEqual(refreshed.malId,99,'expired cache entries should refresh from AniZip');

  var noMapping=new Resolver({fetch:async function(){return {ok:true,status:200,json:async function(){return {mappings:{}};}};}});
  await assert.rejects(noMapping.resolveByAniListId(21),/no cross-database identifiers/);

  var badShape=new Resolver({fetch:async function(){return {ok:true,status:200,json:async function(){return {results:[]};}};}});
  await assert.rejects(badShape.resolveByAniListId(21),/invalid mapping response/);

  var httpError=new Resolver({fetch:async function(){return {ok:false,status:503};}});
  await assert.rejects(httpError.resolveByAniListId(21),/HTTP 503/);

  var invalidId=new Resolver({fetch:async function(){throw new Error('fetch should not run');}});
  await assert.rejects(invalidId.resolveByAniListId(0),/positive AniList ID/);

  process.stdout.write('✓ AniZip identity resolver maps canonical IDs and preserves title/episode metadata\\n');
  process.stdout.write('✓ AniZip identity cache persists, expires, bounds metadata and deduplicates concurrent lookups\\n');
  process.stdout.write('✓ AniZip identity resolver rejects invalid IDs, empty mappings, invalid payloads and HTTP errors\\n');
}
run().catch(function(error){console.error(error.stack||error);process.exitCode=1;});
