import test from "node:test";
import assert from "node:assert/strict";
import { normalizeProviderSources } from "../src/source-normalizer.mjs";

test("normalizes HLS source and subtitle metadata into canonical shape", () => {
  const result = normalizeProviderSources([{
    url:"https://cdn.example/master.m3u8",
    type:"hls",
    quality:"auto",
    server:"AnimeDunya",
    referer:"https://anime-dunya.com/",
    subtitles:[
      {url:"https://cdn.example/en.vtt",label:"English",srclang:"en",default:true},
      {url:"javascript:alert(1)",label:"bad"},
      {url:"https://cdn.example/signs.ass",label:"ASS"}
    ]
  }]);
  assert.equal(result.sources.length,1);
  assert.deepEqual(result.sources[0],{
    url:"https://cdn.example/master.m3u8",type:"hls",isM3U8:true,quality:"auto",
    server:"AnimeDunya",referer:"https://anime-dunya.com/",
    subtitles:[{url:"https://cdn.example/en.vtt",label:"English",srclang:"en",default:true}]
  });
  assert.equal(result.diagnostics.acceptedCount,1);
});

test("infers HLS and MP4 types while rejecting unsafe or unknown URLs", () => {
  const result = normalizeProviderSources([
    {url:"https://cdn.example/video.m3u8"},
    {url:"https://cdn.example/video.mp4"},
    {url:"javascript:alert(1)",type:"hls"},
    {url:"https://cdn.example/file.bin"}
  ]);
  assert.deepEqual(result.sources.map(x=>x.type),["hls","mp4"]);
  assert.equal(result.diagnostics.rejectedCount,2);
});

test("deduplicates sources and subtitles and applies safe list limits", () => {
  const tracks = Array.from({length:15},(_,i)=>({url:"https://cdn.example/"+i+".vtt",label:"Language "+i}));
  const input = Array.from({length:10},()=>({url:"https://cdn.example/master.m3u8",subtitles:tracks}));
  const result = normalizeProviderSources(input);
  assert.equal(result.sources.length,1);
  assert.equal(result.sources[0].subtitles.length,12);
});

test("does not preserve URL credentials or invalid referers", () => {
  const result = normalizeProviderSources([{
    url:"https://user:pass@cdn.example/master.m3u8",
    type:"hls",
    referer:"file:///etc/passwd"
  }]);
  assert.equal(result.sources.length,0);
  const safe = normalizeProviderSources([{url:"https://cdn.example/master.m3u8",type:"hls",referer:"file:///etc/passwd"}]);
  assert.equal(safe.sources[0].referer,undefined);
});


test("preserves valid intro and outro timing in normalized provider sources", () => {
  const result = normalizeProviderSources([{
    url:"https://cdn.example/episode.m3u8",
    type:"hls",
    intro:[12, 88],
    outro:{start:"22:10",end:"22:42"}
  }]);
  assert.deepEqual(result.sources[0].intro,{start:12,end:88});
  assert.deepEqual(result.sources[0].outro,{start:1330,end:1362});
});

test("normalizes nested skip_data and ignores invalid placeholders", () => {
  const result = normalizeProviderSources([{
    url:"https://cdn.example/episode.mp4",
    type:"mp4",
    skip_data:{intro:["00:01:02.5","00:02:10"],outro:[0,0]}
  }]);
  assert.deepEqual(result.sources[0].intro,{start:62.5,end:130});
  assert.equal(result.sources[0].outro,undefined);
});


test("accepts provider intro_data and outro_data aliases with snake-case timestamps", () => {
  const result = normalizeProviderSources([{
    url:"https://cdn.example/episode.m3u8",
    type:"hls",
    intro_data:{start_seconds:90,end_seconds:132},
    outro_data:{start:"21:20",end:"22:15"}
  }]);
  assert.deepEqual(result.sources[0].intro,{start:90,end:132});
  assert.deepEqual(result.sources[0].outro,{start:1280,end:1335});
});
