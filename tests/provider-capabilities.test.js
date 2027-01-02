'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var capabilitiesSource=fs.readFileSync(__dirname+'/../src/provider-capabilities.js','utf8');
var healthSource=fs.readFileSync(__dirname+'/../src/provider-health.js','utf8');
var streamSource=fs.readFileSync(__dirname+'/../src/yozora-stream.js','utf8');
function createContext(){
 var context={window:{},console:console,URLSearchParams:URLSearchParams,URL:URL,setTimeout:setTimeout,clearTimeout:clearTimeout,AbortController:typeof AbortController==='function'?AbortController:undefined,encodeURIComponent:encodeURIComponent};
 vm.runInNewContext(healthSource,context);
 vm.runInNewContext(capabilitiesSource,context);
 vm.runInNewContext(streamSource,context);
 return context;
}
async function run(){
 var context=createContext(),Capabilities=context.window.YozoraProviderCapabilities;
 var capabilities=new Capabilities({now:function(){return 12345;}});
 assert.strictEqual(capabilities.list().length,8);
 assert.strictEqual(capabilities.supports('MegaPlay','dub'),true);
 assert.strictEqual(capabilities.supports('MegaVid','dub'),true);
 assert.strictEqual(capabilities.get('MegaVid').mediaTypes.indexOf('mp4')!==-1,true);
 assert.strictEqual(capabilities.get('MegaVid').automaticFallback,true);
 assert.strictEqual(capabilities.supports('Xanime','dub'),true);
 assert.strictEqual(capabilities.supports('AnimeDunya','dub'),false);
 assert.strictEqual(capabilities.supports('AniZone','dub'),false);
 assert.strictEqual(capabilities.get('AniNeko').automaticFallback,false);
 var observed=capabilities.observe('Xanime',[{
  url:'https://cdn.example/master.m3u8',type:'hls',
  subtitles:[{url:'https://subs.example/en.vtt',label:'English',srclang:'en'}]
 }],'sub');
 assert.deepStrictEqual(Array.prototype.slice.call(observed.sourceTypes),['hls']);
 assert.strictEqual(observed.subtitleCount,1);
 assert.strictEqual(observed.subtitlesAvailable,true);
 assert.deepStrictEqual(Array.prototype.slice.call(observed.subtitleLanguages),['en']);
 var capabilityStore={value:null,getItem:function(){return this.value;},setItem:function(key,value){this.value=value;}};
 var persisted=new Capabilities({now:function(){return 12345;},storage:capabilityStore});
 persisted.observe('AnimeDunya',[{url:'https://cdn.example/episode.m3u8',type:'hls',subtitles:[]}],'sub');
 var restoredCapabilities=new Capabilities({now:function(){return 12346;},storage:capabilityStore});
 assert.strictEqual(restoredCapabilities.getObserved('AnimeDunya').sourceCount,1,'recent source observations should survive a Lab reload');

 var Stream=context.window.YozoraStreamOrchestrator;
 var logs=[];
 var stream=new Stream({
  workerBase:'https://worker.example',
  providerCapabilities:capabilities,
  providerHealth:new context.window.YozoraProviderHealth({now:function(){return 12345;}}),
  onLog:function(message){logs.push(message);}
 });
 stream.providerOrder=['AnimeDunya','AnimeGG'];
 stream.automaticFallbackExcludedProviders=[]; // Explicitly exercise the parked adapter's capability behavior.
 stream.mode='dub';
 stream.selected={title:'Capability Test'};
 var called=[];
 stream.resolveAnimeDunya=async function(){called.push('AnimeDunya');throw new Error('should not run');};
 stream.resolveAnimeGG=async function(){called.push('AnimeGG');return {provider:'AnimeGG',sources:[{url:'https://cdn.example/dub.m3u8'}]};};
 var result=await stream.resolveNextProvider('capability test');
 assert.strictEqual(result.provider,'AnimeGG');
 assert.deepStrictEqual(called,['AnimeGG']);
 assert.ok(logs.some(function(line){return line.indexOf('AnimeDunya skipped')!==-1;}));
 assert.throws(function(){stream.resolveProvider('AnimeDunya');},/does not support DUB/);

 var availabilityStream=new Stream({
  workerBase:'https://worker.example',
  providerHealth:new context.window.YozoraProviderHealth({now:function(){return 20000;}}),
  fetch:async function(){return {ok:true,status:200,text:async function(){return JSON.stringify({found:false,available:false,message:'No episode mapping'});}};}
 });
 availabilityStream.providerOrder=['MegaPlay','Xanime'];
 availabilityStream.selected={id:123,title:'Availability Test'};
 availabilityStream.resolveXanime=async function(){return {provider:'Xanime',sources:[{url:'https://cdn.example/episode.m3u8'}]};};
 var availableResult=await availabilityStream.resolve();
 assert.strictEqual(availableResult.provider,'Xanime');
 assert.strictEqual(availabilityStream.getProviderHealth()[0].status,'unknown','a missing episode mapping must not degrade provider outage health');
 assert.strictEqual(availabilityStream.getProviderHealth()[0].totalFailures,0);

 stream.providerOrder=['Xanime'];
 stream.sequence=0;
 stream.onSources=function(){};
 stream.saveSession=function(){};
 var normalized=stream.normalizeSources({sources:[{
  url:'https://cdn.example/master.m3u8',type:'hls',
  subtitles:[{url:'https://subs.example/en.vtt',label:'English',srclang:'en'}]
 }]},'Xanime','https://xanime.me/');
 stream.publishSources(normalized,'Xanime',0);
 stream.reportProviderSuccess('Xanime','resolution');
 var status=stream.getProviderStatus().find(function(item){return item.provider==='Xanime';});
 assert.strictEqual(status.capabilities.observed.sourceTypes[0],'hls');
 assert.strictEqual(status.capabilities.observed.subtitlesAvailable,true);
 assert.strictEqual(status.capabilities.observed.audioMode,'dub');
 assert.strictEqual(status.health.status,'healthy');

 var signedUrl='https://cdn.anihoshi.tv/55/1/sub/video.mp4?exp=1798833709&sig=private-signature';
 var diagnosticResponse=null;
 var signedStream=new Stream({workerBase:'https://worker.example',fetch:async function(){
  return {ok:true,status:200,text:async function(){return JSON.stringify({provider:'MegaVid',found:true,sources:[{url:signedUrl,type:'mp4'}]});}};
 },onResponse:function(detail){diagnosticResponse=detail;}});
 var resolvedMega=await signedStream.requestJson('/provider/megavid?anilistId=21&ep=1&type=sub','MegaVid provider');
 assert.strictEqual(resolvedMega.sources[0].url,signedUrl,'the signed URL must remain available in memory for playback');
 assert.ok(diagnosticResponse.body.indexOf(signedUrl)===-1,'signed MegaVid URLs must not enter response diagnostics');
 assert.ok(diagnosticResponse.body.indexOf('[signed media URL]')!==-1,'diagnostics should retain a redacted source marker');
 var httpStream=new Stream({workerBase:'https://worker.example',fetch:async function(){
  return {ok:false,status:403,text:async function(){return JSON.stringify({
   provider:'AnimeGG',error:'upstream forbidden',stage:'stream_object_extraction',
   diagnostics:{stages:[{name:'stream_object_extraction',status:'failed'}]}
  });}};
 }});
 var failure=null;
 try{await httpStream.requestJson('/provider/animegg','AnimeGG provider',1000);}catch(error){failure=error;}
 assert.strictEqual(failure.status,403);
 assert.strictEqual(failure.stage,'stream_object_extraction');
 assert.strictEqual(failure.diagnostics.stages[0].status,'failed');
 var notFoundStream=new Stream({workerBase:'https://worker.example',fetch:async function(){
  return {ok:false,status:404,text:async function(){return JSON.stringify({provider:'AnimeDunya',reason:'episode_not_found',stage:'episode_resolution',error:'Episode not found'});}};
 }});
 var notFound=null;
 try{await notFoundStream.requestJson('/provider/animedunya','AnimeDunya provider',1000);}catch(error){notFound=error;}
 assert.strictEqual(notFound.providerNeutral,true);
 assert.strictEqual(notFound.code,'episode_unavailable');
 notFoundStream.providerOrder=['AnimeDunya'];
 notFoundStream.reportProviderFailure('AnimeDunya',notFound.stage,notFound);
 assert.strictEqual(notFoundStream.getProviderHealth()[0].totalFailures,0,'an upstream episode-not-found response must not count as a provider outage');
 httpStream.providerOrder=['AnimeGG'];
 httpStream.reportProviderFailure('AnimeGG',failure.stage,failure);
 assert.strictEqual(httpStream.getProviderHealth()[0].status,'blocked');
 assert.strictEqual(httpStream.getProviderHealth()[0].lastStage,'stream_object_extraction');
 httpStream.reportProviderFailure('AnimeGG','source_validation',new Error('HTTP 403 at https://private.example/secret-token'));
 var sanitized=httpStream.getProviderHealth()[0].lastError;
 assert.ok(sanitized.indexOf('https://')===-1);
 assert.ok(sanitized.indexOf('[upstream URL]')!==-1);
 console.log('Provider capability and health integration tests passed.');
}
run().catch(function(error){console.error(error.stack||error);process.exitCode=1;});
