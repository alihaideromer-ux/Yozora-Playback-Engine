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


test("preserves normalized intro and outro skip intervals from provider metadata", () => {
  const result = normalizeProviderSources([{
    url:"https://cdn.example/master.m3u8",
    type:"hls",
    skip_data:{
      intro:{start:90,end:132},
      outro:[1280,1335]
    }
  }]);
  assert.deepEqual(result.sources[0].intro,{start:90,end:132});
  assert.deepEqual(result.sources[0].outro,{start:1280,end:1335});
});

test("accepts timestamp strings and rejects incomplete or invalid skip intervals", () => {
  const result = normalizeProviderSources([{
    url:"https://cdn.example/master.m3u8",
    type:"hls",
    intro:{start:"00:01:30",end:"00:02:12"},
    outro:{start:0,end:0}
  }]);
  assert.deepEqual(result.sources[0].intro,{start:90,end:132});
  assert.equal(result.sources[0].outro,undefined);
});


test("treats provider zero-length intro and outro placeholders as unavailable", () => {
  const result = normalizeProviderSources([{
    url:"https://cdn.example/master.m3u8",
    type:"hls",
    intro:{start:0,end:0},
    skip_data:{intro:[0,0],outro:[0,0]}
  }]);
  assert.equal(result.sources[0].intro,undefined);
  assert.equal(result.sources[0].outro,undefined);
});
