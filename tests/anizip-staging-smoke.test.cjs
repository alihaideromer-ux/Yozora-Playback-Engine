'use strict';
var assert=require('assert');
var Resolver=require('../src/identity/anizip-resolver.js').AniZipIdentityResolver;
var WORKER=String(process.env.YOZORA_STAGING_WORKER||'https://yozora-hls-proxy-staging.alihaideromer.workers.dev').replace(/\/+$/,'');
// BLEACH (AniList/MAL 269) is included as a historical AnimeDunya success control.
var IDS=[21,166240,207674,269];

function pickTitle(titles,id){
  if(!titles||typeof titles!=='object')return 'AniList '+id;
  var preferred=['en','x-jat','ja','romaji','english'];
  for(var i=0;i<preferred.length;i++){
    var value=titles[preferred[i]];
    if(typeof value==='string'&&value.trim())return value.trim();
    if(value&&typeof value==='object'){
      var nested=Object.keys(value).map(function(k){return value[k];}).find(function(v){return typeof v==='string'&&v.trim();});
      if(nested)return nested.trim();
    }
  }
  var first=Object.keys(titles).map(function(k){return titles[k];}).find(function(v){return typeof v==='string'&&v.trim();});
  return first?first.trim():'AniList '+id;
}
async function getJson(url,timeoutMs){
  var controller=new AbortController(),timer=setTimeout(function(){controller.abort();},timeoutMs||45000);
  try{
    var response=await fetch(url,{headers:{Accept:'application/json','User-Agent':'Yozora-AniZip-Staging-Smoke/1.0'},signal:controller.signal});
    var text=await response.text(),body;
    try{body=JSON.parse(text);}catch(_){body={raw:text.slice(0,500)};}
    return {status:response.status,ok:response.ok,body:body};
  }catch(error){return {status:0,ok:false,error:error.message||String(error)};}
  finally{clearTimeout(timer);}
}
async function probeAnimeDunyaOrigin(malId){
  var controller=new AbortController(),timer=setTimeout(function(){controller.abort();},20000);
  try{
    var response=await fetch('https://anime-dunya.com/en/anime/'+encodeURIComponent(String(malId)),{headers:{
      'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept':'text/html,application/xhtml+xml,application/json,*/*;q=0.8',
      'Accept-Language':'en-US,en;q=0.9'
    },signal:controller.signal,redirect:'follow'});
    var body=await response.text();
    return {http:response.status,contentType:response.headers.get('content-type')||'',server:response.headers.get('server')||'',preview:body.replace(/\\s+/g,' ').slice(0,180)};
  }catch(error){return {http:0,error:error.message||String(error)};}
  finally{clearTimeout(timer);}
}
function summarize(result){
  var body=result.body||{};
  return {http:result.status,found:body.found===true,available:body.available===true,
    reason:body.reason||body.error||body.message||result.error||'',sources:Array.isArray(body.sources)?body.sources.length:0,
    returnedMalId:body.malId||null,provider:body.provider||'',
    providerError:body.error||'',stage:body.stage||'',
    diagnosticStages:Array.isArray(body.diagnostics&&body.diagnostics.stages)?body.diagnostics.stages.map(function(stage){return {name:stage.name,status:stage.status,error:stage.error||''};}):[]};
}
async function run(){
  var health=await getJson(WORKER+'/health',10000);
  assert.strictEqual(health.status,200,'staging Worker health endpoint must be reachable: '+JSON.stringify(health));
  console.log('Staging Worker health passed · '+WORKER+' · '+JSON.stringify(health.body));
  var originControl=await probeAnimeDunyaOrigin(269);
  console.log('ANIMEDUNYA_ORIGIN_CONTROL '+JSON.stringify(originControl));
  var resolver=new Resolver({fetch:fetch});
  for(var i=0;i<IDS.length;i++){
    var id=IDS[i],mapping=await resolver.resolveByAniListId(id),mal=Number(mapping.malId)||0,title=pickTitle(mapping.titles,id);
    assert.ok(mal>0,'AniZip did not return a MAL ID for AniList '+id+'; cannot test MAL-only provider');
    var params=new URLSearchParams({anilistId:String(id),malId:'',title:title,ep:'1',type:'sub'});
    var baselineMega=await getJson(WORKER+'/provider/megaplay?'+params.toString());
    params.set('malId',String(mal));
    var enrichedMega=await getJson(WORKER+'/provider/megaplay?'+params.toString());
    var baselineDunya=await getJson(WORKER+'/provider/animedunya?'+new URLSearchParams({malId:'',ep:'1',type:'sub'}).toString());
    var enrichedDunya=await getJson(WORKER+'/provider/animedunya?'+new URLSearchParams({malId:String(mal),ep:'1',type:'sub'}).toString());
    var record={anilistId:id,malId:mal,title:title,aniZipIdFields:Object.keys(mapping.ids).length,
      megaPlay:{withoutAniZipMal:summarize(baselineMega),withAniZipMal:summarize(enrichedMega)},
      animeDunya:{withoutMal:summarize(baselineDunya),withAniZipMal:summarize(enrichedDunya)}};
    console.log('STAGING_IDENTITY_RESULT '+JSON.stringify(record));
    assert.ok(baselineMega.status>0&&enrichedMega.status>0,'MegaPlay staging requests did not return HTTP responses for AniList '+id);
    assert.ok(baselineDunya.status>0&&enrichedDunya.status>0,'AnimeDunya staging requests did not return HTTP responses for AniList '+id);
  }
  console.log('AniZip staging provider comparison completed. Provider availability is reported as evidence, not treated as a guaranteed pass condition.');
}
run().catch(function(error){console.error(error.stack||error);process.exitCode=1;});
