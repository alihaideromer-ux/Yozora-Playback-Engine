'use strict';

// Optional live contract probe for AniZip. Kept outside the default offline test
// suite so normal SDK tests never depend on a third-party service being online.
var assert=require('assert');
var https=require('https');

var animeId=Number(process.argv[2])||21;
var endpoint='https://api.ani.zip/mappings?anilist_id='+encodeURIComponent(String(animeId));

function getJson(url){
  return new Promise(function(resolve,reject){
    var request=https.get(url,{headers:{Accept:'application/json','User-Agent':'Yozora-AniZip-Contract-Test/1.0'}},function(response){
      var body='';
      response.setEncoding('utf8');
      response.on('data',function(chunk){body+=chunk;});
      response.on('end',function(){
        if(response.statusCode<200||response.statusCode>=300){
          reject(new Error('AniZip returned HTTP '+response.statusCode+' for '+url+' · '+body.slice(0,300)));
          return;
        }
        try{resolve(JSON.parse(body));}
        catch(error){reject(new Error('AniZip returned invalid JSON: '+error.message));}
      });
    });
    request.setTimeout(10000,function(){request.destroy(new Error('AniZip request timed out after 10 seconds'));});
    request.on('error',reject);
  });
}

getJson(endpoint).then(function(payload){
  assert.ok(payload&&typeof payload==='object'&&!Array.isArray(payload),'response must be a JSON object');
  assert.ok(payload.mappings&&typeof payload.mappings==='object'&&!Array.isArray(payload.mappings),'response must contain a mappings object');
  var mappingKeys=Object.keys(payload.mappings);
  assert.ok(mappingKeys.length>0,'mappings must contain at least one cross-database identifier');
  var episodeCount=payload.episodes&&typeof payload.episodes==='object'?Object.keys(payload.episodes).length:0;
  var titleKeys=payload.titles&&typeof payload.titles==='object'?Object.keys(payload.titles):[];
  console.log('AniZip live contract probe passed');
  console.log('AniList ID: '+animeId);
  console.log('Mapped ID fields: '+mappingKeys.join(', '));
  console.log('Title languages: '+(titleKeys.join(', ')||'(none returned)'));
  console.log('Episode records: '+episodeCount);
  console.log('Top-level fields: '+Object.keys(payload).join(', '));
}).catch(function(error){
  console.error('AniZip live contract probe failed: '+error.message);
  process.exitCode=1;
});
