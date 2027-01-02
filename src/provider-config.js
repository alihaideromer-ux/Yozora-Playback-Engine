(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory(typeof globalThis!=='undefined'?globalThis:this);
else root.YozoraProviderConfig=factory(root);
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(root){
'use strict';
var STORAGE_KEY='yozora_provider_runtime_config_v1';
var DEFINITIONS=[
 {id:'megaplay',name:'MegaPlay',enabled:true,streamLookup:true,health:'Working in latest observed playback log'},
 {id:'xanime',name:'Xanime',enabled:true,streamLookup:true,health:'Not yet verified'},
 {id:'animedunya',name:'AnimeDunya',enabled:true,streamLookup:true,health:'Not yet verified'},
 {id:'megavid',name:'MegaVid',enabled:true,streamLookup:true,health:'Not yet verified'},
 {id:'animegg',name:'AnimeGG',enabled:true,streamLookup:false,health:'Unstable'},
 {id:'anizone',name:'AniZone',enabled:false,streamLookup:false,health:'Not working'},
 {id:'animeparadise',name:'AnimeParadise',enabled:false,streamLookup:false,health:'Not working'}
];
function clone(value){return JSON.parse(JSON.stringify(value));}
function storageOrDefault(storage){
 if(storage!==undefined)return storage;
 try{return root&&root.localStorage?root.localStorage:null;}catch(ignore){return null;}
}
function defaults(){
 return {schemaVersion:1,updatedAt:null,providers:DEFINITIONS.map(function(item,index){
  return {id:item.id,name:item.name,enabled:item.enabled,streamLookup:item.streamLookup,priority:index+1};
 })};
}
function normalize(input){
 var base=defaults(),source=input&&Array.isArray(input.providers)?input.providers:[];
 base.providers.forEach(function(provider){
  var found=source.find(function(item){return item&&String(item.id||'').toLowerCase()===provider.id;});
  if(!found)return;
  if(typeof found.enabled==='boolean')provider.enabled=found.enabled;
  if(typeof found.streamLookup==='boolean')provider.streamLookup=found.streamLookup;
  var priority=Number(found.priority);
  if(Number.isFinite(priority)&&priority>0)provider.priority=Math.floor(priority);
 });
 base.providers.sort(function(a,b){return a.priority-b.priority||a.id.localeCompare(b.id);});
 base.providers.forEach(function(provider,index){provider.priority=index+1;});
 base.updatedAt=typeof input.updatedAt==='string'?input.updatedAt:null;
 return base;
}
function load(options){
 options=options||{};
 var storage=storageOrDefault(options.storage);
 if(!storage||typeof storage.getItem!=='function')return defaults();
 try{
  var raw=storage.getItem(options.storageKey||STORAGE_KEY);
  return raw?normalize(JSON.parse(raw)):defaults();
 }catch(ignore){return defaults();}
}
function save(value,options){
 options=options||{};
 var storage=storageOrDefault(options.storage);
 var next=normalize(value);
 next.updatedAt=new Date().toISOString();
 if(!storage||typeof storage.setItem!=='function')throw new Error('Provider settings storage is unavailable in this browser.');
 storage.setItem(options.storageKey||STORAGE_KEY,JSON.stringify(next));
 return clone(next);
}
function ordered(value){
 return normalize(value).providers.map(function(provider){return provider.name;});
}
function lookupOrder(value){
 return normalize(value).providers.filter(function(provider){return provider.enabled&&provider.streamLookup;}).map(function(provider){return provider.name;});
}
function excluded(value){
 var enabled=lookupOrder(value);
 return normalize(value).providers.filter(function(provider){return enabled.indexOf(provider.name)===-1;}).map(function(provider){return provider.name;});
}
function definition(id){
 return DEFINITIONS.find(function(item){return item.id===String(id||'').toLowerCase()||item.name.toLowerCase()===String(id||'').toLowerCase();})||null;
}
return {STORAGE_KEY:STORAGE_KEY,definitions:function(){return clone(DEFINITIONS);},defaults:defaults,normalize:normalize,load:load,save:save,ordered:ordered,lookupOrder:lookupOrder,excluded:excluded,definition:definition};
});
