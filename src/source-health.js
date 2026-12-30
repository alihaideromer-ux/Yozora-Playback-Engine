(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.YozoraSourceHealth=factory();
})(typeof window!=='undefined'?window:this,function(){
'use strict';
var DEFAULTS={failureThreshold:2,baseCooldownMs:90000,maxCooldownMs:900000,recordTtlMs:7*24*60*60*1000};
function hash(value){var text=String(value||''),h=2166136261;for(var i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return ('00000000'+(h>>>0).toString(16)).slice(-8);}
function sourceIdentity(source){
 source=source||{};var url=String(source.url||''),host='',path='';
 try{var parsed=new URL(url);host=parsed.host.toLowerCase();path=parsed.pathname||'/';}catch(error){}
 var server=String(source.server||'').toLowerCase().replace(/[^a-z0-9._-]+/g,'-').slice(0,48);
 var provider=String(source.provider||'unknown').toLowerCase().replace(/[^a-z0-9._-]+/g,'-').slice(0,48);
 var type=String(source.type||(/\.m3u8(?:$|[?#])/i.test(url)?'hls':'unknown')).toLowerCase();
 return provider+'|'+server+'|'+host+'|'+hash(path)+'|'+type;
}
function SourceHealth(options){
 options=options||{};this.options={};Object.keys(DEFAULTS).forEach(function(key){this.options[key]=Number(options[key])||DEFAULTS[key];},this);
 this.now=typeof options.now==='function'?options.now:Date.now;this.storage=options.storage||null;this.storageKey=String(options.storageKey||'yozora_source_health_v1');this.records=Object.create(null);this._load();
}
SourceHealth.prototype.keyFor=function(source){return 'source_'+hash(sourceIdentity(source));};
SourceHealth.prototype._load=function(){
 if(!this.storage||typeof this.storage.getItem!=='function')return;
 try{var parsed=JSON.parse(this.storage.getItem(this.storageKey)||'{}'),now=this.now(),self=this;Object.keys(parsed).forEach(function(key){var row=parsed[key];if(row&&typeof row==='object'&&now-Number(row.updatedAt||0)<self.options.recordTtlMs)self.records[key]=self._normalize(row);});}catch(error){}
};
SourceHealth.prototype._normalize=function(row){return {status:row.status||'unknown',failures:Math.max(0,Number(row.failures)||0),successes:Math.max(0,Number(row.successes)||0),lastFailureAt:Number(row.lastFailureAt)||0,lastSuccessAt:Number(row.lastSuccessAt)||0,cooldownUntil:Number(row.cooldownUntil)||0,lastError:String(row.lastError||'').slice(0,140),updatedAt:Number(row.updatedAt)||this.now()};};
SourceHealth.prototype._save=function(){if(!this.storage||typeof this.storage.setItem!=='function')return;try{this.storage.setItem(this.storageKey,JSON.stringify(this.records));}catch(error){}};
SourceHealth.prototype.get=function(source){
 var key=typeof source==='string'?source:this.keyFor(source),row=this.records[key];
 if(!row)return {key:key,status:'unknown',failures:0,successes:0,cooldownUntil:0,remainingMs:0,available:true,lastError:''};
 var remaining=Math.max(0,row.cooldownUntil-this.now()),status=row.status;if(remaining===0&&status==='cooling')status='half-open';
 return {key:key,status:status,failures:row.failures,successes:row.successes,cooldownUntil:row.cooldownUntil,remainingMs:remaining,available:remaining===0,lastFailureAt:row.lastFailureAt,lastSuccessAt:row.lastSuccessAt,lastError:row.lastError};
};
SourceHealth.prototype.recordFailure=function(source,error){
 var key=this.keyFor(source),row=this.records[key]||(this.records[key]=this._normalize({})),now=this.now();
 row.failures++;row.status='degraded';row.lastFailureAt=now;row.lastError=String(error&&error.message||error||'Source playback failed').replace(/https?:\/\/[^\s]+/gi,'[URL]').slice(0,140);
 if(row.failures>=this.options.failureThreshold){var exponent=Math.min(4,row.failures-this.options.failureThreshold);row.status='cooling';row.cooldownUntil=now+Math.min(this.options.maxCooldownMs,this.options.baseCooldownMs*Math.pow(2,exponent));}
 row.updatedAt=now;this._save();return this.get(key);
};
SourceHealth.prototype.recordSuccess=function(source){
 var key=this.keyFor(source),row=this.records[key]||(this.records[key]=this._normalize({})),now=this.now();
 row.status='healthy';row.failures=0;row.successes++;row.lastSuccessAt=now;row.cooldownUntil=0;row.lastError='';row.updatedAt=now;this._save();return this.get(key);
};
SourceHealth.prototype.rank=function(sources){
 var self=this,rows=(Array.isArray(sources)?sources:[]).map(function(source,index){var state=self.get(source);return {source:source,index:index,state:state,rank:state.status==='healthy'?0:state.status==='unknown'?1:state.status==='degraded'?2:3};});
 rows.sort(function(a,b){return a.rank-b.rank||(a.state.remainingMs-b.state.remainingMs)||a.index-b.index;});return rows.map(function(row){return row.source;});
};
SourceHealth.prototype.reset=function(source){if(source)delete this.records[this.keyFor(source)];else this.records=Object.create(null);this._save();};
return SourceHealth;
});