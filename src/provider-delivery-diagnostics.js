(function(root){
'use strict';
function safeUrl(value){
 if(!value)return '';
 try{var u=new URL(String(value),root.location&&root.location.href||'https://local.invalid');return u.host+u.pathname;}catch(error){return String(value).slice(0,120).replace(/[?#].*$/,'?[redacted]');}
}
function DeliveryDiagnostics(options){
 options=options||{};this.limit=Math.max(5,Number(options.limit)||30);this.history=[];this.current=null;this.listeners=[];
}
DeliveryDiagnostics.prototype.subscribe=function(fn){if(typeof fn!=='function')return function(){};this.listeners.push(fn);var self=this;return function(){self.listeners=self.listeners.filter(function(item){return item!==fn;});};};
DeliveryDiagnostics.prototype._notify=function(){var snapshot=this.snapshot();this.listeners.slice().forEach(function(fn){try{fn(snapshot);}catch(error){}});};
DeliveryDiagnostics.prototype.begin=function(meta){
 var trace={id:'yd-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),startedAt:Date.now(),provider:String(meta&&meta.provider||'All providers'),title:String(meta&&meta.title||''),episode:Number(meta&&meta.episode)||1,mode:String(meta&&meta.mode||'sub'),status:'running',stages:[]};
 this.current=trace;this.history.unshift(trace);if(this.history.length>this.limit)this.history.length=this.limit;
 this.stage('provider_request_started',{message:'Provider resolution started'});return trace.id;
};
DeliveryDiagnostics.prototype.stage=function(name,detail){
 if(!this.current)return null;detail=detail||{};var row={name:String(name),at:Date.now(),elapsedMs:Date.now()-this.current.startedAt,status:detail.status==null?null:Number(detail.status),ok:detail.ok==null?null:!!detail.ok,message:String(detail.message||''),bytes:detail.bytes==null?null:Number(detail.bytes),contentType:String(detail.contentType||''),url:safeUrl(detail.url),failure:String(detail.failure||'')};
 this.current.stages.push(row);if(row.ok===false){this.current.status='failed';this.current.failure=row.failure||row.message||row.name;}else if(name==='first_frame'){this.current.status='verified';}else if(name==='playback_started'&&this.current.status!=='verified'){this.current.status='playing';}
 this._notify();return row;
};
DeliveryDiagnostics.prototype.finish=function(status,message){
 if(!this.current)return;this.current.status=status||this.current.status;this.current.finishedAt=Date.now();if(message)this.current.failure=String(message);this._notify();this.current=null;
};
DeliveryDiagnostics.prototype.snapshot=function(){return this.history.map(function(trace){return {id:trace.id,startedAt:trace.startedAt,provider:trace.provider,title:trace.title,episode:trace.episode,mode:trace.mode,status:trace.status,failure:trace.failure||'',stages:trace.stages.slice()};});};
root.YozoraDeliveryDiagnostics=DeliveryDiagnostics;
})(typeof window!=='undefined'?window:this);
