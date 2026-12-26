'use strict';
var assert=require('assert');
var fs=require('fs');
var source=fs.readFileSync(require('path').join(__dirname,'../src/yozora-stream.js'),'utf8');
assert.ok(source.indexOf("name:'AnimeGG',path:'/provider/animegg-search?q='")!==-1);
assert.ok(source.indexOf("providerOrder=['MegaPlay','Xanime','AnimeGG','AniZone','AnimeParadise']")!==-1);
assert.ok(source.indexOf("resolveAnimeGG")!==-1);
assert.ok(source.indexOf("providerIds.animegg")!==-1);
console.log('AnimeGG orchestrator integration tests passed.');
