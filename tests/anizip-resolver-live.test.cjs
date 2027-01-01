'use strict';
var assert=require('assert');
var Resolver=require('../src/identity/anizip-resolver.js').AniZipIdentityResolver;

async function run(){
  if(typeof fetch!=='function')throw new Error('This live resolver probe requires Node.js 18+ fetch.');
  var resolver=new Resolver({fetch:fetch});
  var ids=[21,166240,207674];
  for(var i=0;i<ids.length;i++){
    var result=await resolver.resolveByAniListId(ids[i]);
    assert.strictEqual(result.anilistId,ids[i]);
    assert.ok(Object.keys(result.ids).length>1,'expected cross-database IDs for '+ids[i]);
    assert.ok(result.titles&&typeof result.titles==='object');
    assert.ok(result.episodes&&typeof result.episodes==='object');
    console.log('AniZip resolver live test passed · AniList '+ids[i]+' · '+Object.keys(result.ids).length+' IDs · '+Object.keys(result.titles).length+' title languages · '+Object.keys(result.episodes).length+' episodes');
  }
}
run().catch(function(error){console.error('AniZip resolver live test failed: '+error.message);process.exitCode=1;});
