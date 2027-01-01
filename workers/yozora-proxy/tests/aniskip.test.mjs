import test from "node:test";
import assert from "node:assert/strict";
import { fetchAniSkipTimes, attachAniSkip } from "../src/aniskip.mjs";
function response(payload,status=200){return {ok:status>=200&&status<300,status,json:async()=>payload};}
test("fetches opening and ending ranges from AniSkip using the MAL ID",async()=>{
 let requested="";
 const result=await fetchAniSkipTimes({malId:21,episode:1,fetchImpl:async url=>{
  requested=String(url);return response({found:true,results:[
   {skipType:"op",interval:{startTime:91.2,endTime:181.4}},
   {skipType:"ed",interval:{startTime:1320,endTime:1410}}
  ]});
 }});
 assert.match(requested,/skip-times\/21\/1/);assert.match(requested,/types=op/);assert.match(requested,/types=ed/);assert.match(requested,/episodeLength=0/);
 assert.deepEqual(result.intro,{start:91.2,end:181.4});assert.deepEqual(result.outro,{start:1320,end:1410});
});
test("maps AniList ID to MAL ID when selected title has no MAL ID",async()=>{
 const requests=[];
 const result=await fetchAniSkipTimes({anilistId:16498,episode:2,fetchImpl:async(url,options)=>{
  requests.push({url:String(url),options});
  if(String(url).includes("graphql.anilist.co"))return response({data:{Media:{idMal:22319}}});
  return response({found:true,results:[{skipType:"mixed-op",interval:{startTime:75,endTime:130}}]});
 }});
 assert.equal(requests.length,2);assert.match(requests[1].url,/skip-times\/22319\/2/);
 assert.deepEqual(result.intro,{start:75,end:130});assert.equal(result.outro,null);
});
test("attaches AniSkip ranges to each provider source without replacing native timestamps",async()=>{
 const result=await attachAniSkip({found:true,available:true,sources:[
  {url:"https://cdn.example/a.m3u8",intro:{start:80,end:120}},
  {url:"https://cdn.example/b.m3u8"}
 ]},{malId:21,episode:1,fetchImpl:async()=>response({found:true,results:[
  {skipType:"op",interval:{startTime:90,endTime:180}},
  {skipType:"ed",interval:{startTime:1320,endTime:1410}}
 ]})});
 assert.deepEqual(result.sources[0].intro,{start:80,end:120});assert.deepEqual(result.sources[0].outro,{start:1320,end:1410});
 assert.deepEqual(result.sources[1].intro,{start:90,end:180});assert.equal(result.skipMetadata.status,"found");
});
test("does not fail provider playback when AniSkip has no matching metadata",async()=>{
 const original={found:true,available:true,sources:[{url:"https://cdn.example/a.m3u8"}]};
 const result=await attachAniSkip(original,{malId:21,episode:1,fetchImpl:async()=>response({found:false,results:[]})});
 assert.equal(result.sources[0].intro,undefined);assert.equal(result.skipMetadata.status,"not-found");
});
test("does not call AniSkip for unavailable provider results",async()=>{
 const original={found:false,available:false};
 const result=await attachAniSkip(original,{malId:21,episode:1,fetchImpl:async()=>{throw new Error("must not be called");}});
 assert.equal(result,original);
});
