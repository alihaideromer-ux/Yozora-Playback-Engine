(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.YozoraProviderHealth=factory();
})(typeof window!=='undefined'?window:this,function(){
'use strict';
var DEFAULTS={failureThreshold:3,baseCooldownMs:60000,maxCooldownMs:900000,blockedCooldownMs:300000,rateLimitCooldownMs:120000,recordTtlMs:86400000};
function ProviderHealth(options){
 options=options||{};
 this.options={};
 Object.keys(DEFAULTS).forEach(function(key){this.options[key]=Number(options[key])||DEFAULTS[key];},this);
 this.now=typeof options.now==='function'?options.now:Date.now;
 this.storage=options.storage||null;
 this.storageKey=String(options.storageKey||'yozora_provider_health_v1');
 this.records=Object.create(null);
 this._load();
}
ProviderHealth.prototype._load=function(){
 if(!this.storage||typeof this.storage.getItem!=='function')return;
 try{
  var parsed=JSON.parse(this.storage.getItem(this.storageKey)||'{}'),now=this.now(),self=this;
  Object.keys(parsed).forEach(function(name){
   var row=parsed[name];
   if(row&&typeof row==='object'&&now-Number(row.updatedAt||0)<self.options.recordTtlMs){
    self.records[name]=self._normalize(row);
   }
  });
 }catch(error){}
};
ProviderHealth.prototype._save=function(){
 if(!this.storage||typeof this.storage.setItem!=='function')return;
 try{this.storage.setItem(this.storageKey,JSON.stringify(this.records));}catch(error){}
};
ProviderHealth.prototype._normalize=function(row){
 var legacyPlaybackOnly=!row.resolutionStatus&&row.lastStage==='playback';
 return {
  status:legacyPlaybackOnly?'unknown':(row.status||'unknown'),
  consecutiveFailures:legacyPlaybackOnly?0:Math.max(0,Number(row.consecutiveFailures)||0),
  totalFailures:Math.max(0,Number(row.totalFailures)||0),
  totalSuccesses:Math.max(0,Number(row.totalSuccesses)||0),
  lastFailureAt:Number(row.lastFailureAt)||0,lastSuccessAt:Number(row.lastSuccessAt)||0,
  cooldownUntil:legacyPlaybackOnly?0:(Number(row.cooldownUntil)||0),
  lastStage:row.lastStage||'',lastError:row.lastError||'',
  resolutionStatus:legacyPlaybackOnly?'unknown':(row.resolutionStatus||row.status||'unknown'),
  resolutionFailures:legacyPlaybackOnly?0:Math.max(0,Number(row.resolutionFailures)||0),
  resolutionSuccesses:Math.max(0,Number(row.resolutionSuccesses)||0),
  lastResolutionAt:Number(row.lastResolutionAt)||0,lastResolutionError:row.lastResolutionError||'',
  playbackStatus:row.playbackStatus||(legacyPlaybackOnly?'degraded':'unknown'),
  playbackFailures:row.playbackFailures==null?(legacyPlaybackOnly?1:0):Math.max(0,Number(row.playbackFailures)||0),
  playbackSuccesses:Math.max(0,Number(row.playbackSuccesses)||0),
  lastPlaybackAt:Number(row.lastPlaybackAt)||(legacyPlaybackOnly?Number(row.updatedAt)||0:0),
  lastPlaybackError:row.lastPlaybackError||(legacyPlaybackOnly?row.lastError||'':''),
  updatedAt:Number(row.updatedAt)||this.now()
 };
};
ProviderHealth.prototype._record=function(name){
 name=String(name||'').trim();
 if(!name)throw new Error('Provider name is required.');
 if(!this.records[name])this.records[name]=this._normalize({});
 return this.records[name];
};
ProviderHealth.prototype.recordSuccess=function(name,stage){
 var row=this._record(name),now=this.now(),kind=stage==='playback'?'playback':'resolution';
 if(kind==='playback'){
  row.playbackStatus='healthy';row.playbackSuccesses++;row.lastPlaybackAt=now;row.lastPlaybackError='';
 }else{
  row.status='healthy';row.resolutionStatus='healthy';row.consecutiveFailures=0;row.totalSuccesses++;
  row.resolutionSuccesses++;row.lastResolutionAt=now;row.lastResolutionError='';
  row.lastSuccessAt=now;row.cooldownUntil=0;
 }
 row.lastStage=kind;row.updatedAt=now;
 this._save();return this.get(name);
};
ProviderHealth.prototype.recordFailure=function(name,stage,error){
 var row=this._record(name),now=this.now(),kind=stage==='playback'?'playback':'resolution';
 var message=String(error&&error.message||error||'Provider failed'),status=Number(error&&error.status||error&&error.statusCode)||0;
 row.totalFailures++;row.lastFailureAt=now;row.lastStage=stage||kind;row.lastError=message;row.updatedAt=now;
 if(kind==='playback'){
  row.playbackFailures++;row.playbackStatus='degraded';row.lastPlaybackAt=now;row.lastPlaybackError=message;
  this._save();return this.get(name);
 }
 row.consecutiveFailures++;row.resolutionFailures++;row.lastResolutionAt=now;row.lastResolutionError=message;
 var blocked=status===401||status===403||status===410||/HTTP (401|403|410)\b/i.test(message);
 var rateLimited=status===429||/HTTP 429\b/i.test(message);
 if(blocked){row.status='blocked';row.resolutionStatus='blocked';row.cooldownUntil=now+this.options.blockedCooldownMs;}
 else if(rateLimited){row.status='rate-limited';row.resolutionStatus='rate-limited';row.cooldownUntil=now+this.options.rateLimitCooldownMs;}
 else if(row.consecutiveFailures>=this.options.failureThreshold){
  row.status='open';row.resolutionStatus='open';
  var exponent=Math.min(4,row.consecutiveFailures-this.options.failureThreshold);
  row.cooldownUntil=now+Math.min(this.options.maxCooldownMs,this.options.baseCooldownMs*Math.pow(2,exponent));
 }else{row.status='degraded';row.resolutionStatus='degraded';row.cooldownUntil=0;}
 this._save();return this.get(name);
};
ProviderHealth.prototype.get=function(name){
 var row=this.records[String(name||'')];
 if(!row)return {provider:String(name||''),status:'unknown',resolutionStatus:'unknown',consecutiveFailures:0,totalFailures:0,totalSuccesses:0,cooldownUntil:0,available:true,remainingMs:0,lastStage:'',lastError:'',resolutionFailures:0,resolutionSuccesses:0,lastResolutionAt:0,lastResolutionError:'',playbackStatus:'unknown',playbackFailures:0,playbackSuccesses:0,lastPlaybackAt:0,lastPlaybackError:''};
 var now=this.now(),remaining=Math.max(0,row.cooldownUntil-now),status=row.status;
 if(remaining===0&&(status==='open'||status==='blocked'||status==='rate-limited'))status='half-open';
 return {provider:String(name),status:status,resolutionStatus:status,consecutiveFailures:row.consecutiveFailures,totalFailures:row.totalFailures,totalSuccesses:row.totalSuccesses,cooldownUntil:row.cooldownUntil,available:remaining===0,remainingMs:remaining,lastStage:row.lastStage,lastError:row.lastError,lastSuccessAt:row.lastSuccessAt,lastFailureAt:row.lastFailureAt,resolutionFailures:row.resolutionFailures,resolutionSuccesses:row.resolutionSuccesses,lastResolutionAt:row.lastResolutionAt,lastResolutionError:row.lastResolutionError,playbackStatus:row.playbackStatus,playbackFailures:row.playbackFailures,playbackSuccesses:row.playbackSuccesses,lastPlaybackAt:row.lastPlaybackAt,lastPlaybackError:row.lastPlaybackError};
};
ProviderHealth.prototype.isAvailable=function(name){return this.get(name).available;};
ProviderHealth.prototype.list=function(names){
 var self=this,keys=Array.isArray(names)?names:Object.keys(this.records);
 return keys.map(function(name){return self.get(name);});
};
ProviderHealth.prototype.reset=function(name){
 if(name)delete this.records[String(name)];
 else this.records=Object.create(null);
 this._save();
};
ProviderHealth.prototype.nextAvailable=function(names,startIndex){
 var list=Array.isArray(names)?names:[],start=Math.max(0,Number(startIndex)||0);
 for(var i=start;i<list.length;i++)if(this.isAvailable(list[i]))return {provider:list[i],index:i,halfOpen:this.get(list[i]).status==='half-open'};
 var earliest=null;
 for(var j=start;j<list.length;j++){
  var state=this.get(list[j]);
  if(!earliest||state.remainingMs<earliest.remainingMs)earliest={provider:list[j],index:j,remainingMs:state.remainingMs};
 }
 return earliest;
};
return ProviderHealth;
});
