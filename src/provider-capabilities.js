(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.YozoraProviderCapabilities=factory();
})(typeof window!=='undefined'?window:this,function(){
'use strict';
var DEFINITIONS=[
 {provider:'MegaPlay',audio:['sub','dub'],mediaTypes:['hls','mp4'],subtitles:'dynamic',automaticFallback:true,priority:1},
 {provider:'MegaVid',audio:['sub','dub'],mediaTypes:['mp4'],subtitles:'dynamic',automaticFallback:true,priority:7},
 {provider:'Xanime',audio:['sub','dub'],mediaTypes:['hls','mp4'],subtitles:'dynamic',automaticFallback:true,priority:2},
 {provider:'AnimeDunya',audio:['sub'],mediaTypes:['hls'],subtitles:'dynamic',automaticFallback:true,priority:3},
 {provider:'AnimeGG',audio:['sub','dub'],mediaTypes:['hls','mp4'],subtitles:'dynamic',automaticFallback:true,priority:4},
 {provider:'AniZone',audio:['sub'],mediaTypes:['hls'],subtitles:'dynamic',automaticFallback:true,priority:5},
 {provider:'AnimeParadise',audio:['sub'],mediaTypes:['hls'],subtitles:'dynamic',automaticFallback:true,priority:6},
 {provider:'AniNeko',audio:['sub','dub'],mediaTypes:['hls','mp4'],subtitles:'dynamic',automaticFallback:false,priority:null}
];
function clone(value){return JSON.parse(JSON.stringify(value));}
function ProviderCapabilities(options){
 options=options||{};
 this.now=typeof options.now==='function'?options.now:Date.now;
 this.storage=options.storage||null;
 this.storageKey=String(options.storageKey||'yozora_provider_capabilities_v1');
 this.observationTtlMs=Math.max(60000,Number(options.observationTtlMs)||7*24*60*60*1000);
 this.observations=Object.create(null);
 this._load();
}
ProviderCapabilities.prototype._load=function(){
 if(!this.storage||typeof this.storage.getItem!=='function')return;
 try{
  var saved=JSON.parse(this.storage.getItem(this.storageKey)||'{}'),now=this.now(),self=this;
  Object.keys(saved).forEach(function(name){
   var definition=self.definition(name),row=saved[name];
   if(definition&&row&&typeof row==='object'&&now-Number(row.observedAt||0)<self.observationTtlMs){
    self.observations[definition.provider]=row;
   }
  });
 }catch(error){}
};
ProviderCapabilities.prototype._save=function(){
 if(!this.storage||typeof this.storage.setItem!=='function')return;
 try{this.storage.setItem(this.storageKey,JSON.stringify(this.observations));}catch(error){}
};
ProviderCapabilities.prototype.definition=function(name){
 var key=String(name||'').toLowerCase();
 return DEFINITIONS.find(function(item){return item.provider.toLowerCase()===key;})||null;
};
ProviderCapabilities.prototype.supports=function(name,mode){
 var item=this.definition(name);
 return !!item&&item.audio.indexOf(mode==='dub'?'dub':'sub')!==-1;
};
ProviderCapabilities.prototype.observe=function(name,sources,mode){
 var definition=this.definition(name);
 if(!definition)return null;
 var list=Array.isArray(sources)?sources:[];
 var types=[],languages=[],subtitleCount=0;
 list.forEach(function(source){
  var type=String(source&&source.type||(/\.m3u8(?:$|[?#])/i.test(String(source&&source.url||''))?'hls':(/\.mp4(?:$|[?#])/i.test(String(source&&source.url||''))?'mp4':''))).toLowerCase();
  if(type&&types.indexOf(type)===-1)types.push(type);
  var tracks=Array.isArray(source&&source.subtitles)?source.subtitles:[];
  subtitleCount+=tracks.length;
  tracks.forEach(function(track){
   var lang=String(track&& (track.srclang||track.lang||track.language||track.label)||'').trim();
   if(lang&&languages.indexOf(lang)===-1)languages.push(lang);
  });
 });
 var observation={
  provider:definition.provider,observedAt:this.now(),audioMode:mode==='dub'?'dub':'sub',
  sourceCount:list.length,sourceTypes:types.sort(),subtitleCount:subtitleCount,
  subtitlesAvailable:subtitleCount>0,subtitleLanguages:languages
 };
 this.observations[definition.provider]=observation;
 this._save();
 return clone(observation);
};
ProviderCapabilities.prototype.get=function(name){
 var definition=this.definition(name);
 if(!definition)return null;
 var result=clone(definition),observed=this.observations[definition.provider];
 result.observed=observed?clone(observed):null;
 return result;
};
ProviderCapabilities.prototype.list=function(names){
 var self=this,keys=Array.isArray(names)?names:DEFINITIONS.map(function(item){return item.provider;});
 return keys.map(function(name){return self.get(name);}).filter(Boolean);
};
ProviderCapabilities.prototype.getObserved=function(name){
 var row=this.observations[String(name||'')];
 return row?clone(row):null;
};
return ProviderCapabilities;
});
