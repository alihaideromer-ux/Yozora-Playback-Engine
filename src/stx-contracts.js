(function(root,factory){
'use strict';
var api=factory();
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.STXContracts=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
var CONTRACT='stx';
var CONTRACT_VERSION=1;
var PREFIX_BY_KIND={workspace:'ws',playlist:'pl',provider:'prv',source:'src',resource:'res',request:'req','playback-session':'pbs',capture:'cap','evidence-part':'evp',analysis:'anl',finding:'fnd',mechanism:'mec',strategy:'sty','regression-test':'tst'};
var RECORD_KINDS=[
 'workspace','playlist','provider','source','resource','request',
 'playback-session','capture','evidence-part','analysis','finding',
 'mechanism','strategy','regression-test'
];
function isObject(value){
 return !!value&&typeof value==='object'&&!Array.isArray(value);
}
function isNonEmptyString(value){
 return typeof value==='string'&&value.trim().length>0;
}
function nowIso(){
 return new Date().toISOString();
}
function randomHex(bytes){
 var values=new Uint8Array(bytes),cryptoObject=null;
 try{
  if(typeof globalThis!=='undefined'&&globalThis.crypto)cryptoObject=globalThis.crypto;
 }catch(ignore){}
 if(cryptoObject&&typeof cryptoObject.getRandomValues==='function'){
  cryptoObject.getRandomValues(values);
 }else{
  for(var i=0;i<values.length;i++)values[i]=Math.floor(Math.random()*256);
 }
 var output='';
 for(var j=0;j<values.length;j++)output+=('0'+values[j].toString(16)).slice(-2);
 return output;
}
function createId(prefix){
 var clean=String(prefix||'').toLowerCase().replace(/[^a-z0-9]+/g,'').slice(0,12);
 if(!clean)throw new TypeError('A non-empty ID prefix is required.');
 return clean+'_'+randomHex(16);
}
function createRecord(kind,data,options){
 options=options||{};
 if(!isNonEmptyString(kind))throw new TypeError('Record kind is required.');
 if(!isObject(data))throw new TypeError('Record data must be an object.');
 var timestamp=options.createdAt||nowIso();
 return {
  contract:CONTRACT,
  contractVersion:CONTRACT_VERSION,
  kind:String(kind),
  id:options.id||createId(PREFIX_BY_KIND[kind]||String(kind).slice(0,3)),
  schemaVersion:1,
  revision:1,
  createdAt:timestamp,
  updatedAt:options.updatedAt||timestamp,
  data:data
 };
}
function createEvent(kind,payload,context){
 context=context||{};
 if(!isNonEmptyString(kind))throw new TypeError('Event kind is required.');
 if(!isObject(payload))throw new TypeError('Event payload must be an object.');
 var event={
  contract:CONTRACT,
  contractVersion:CONTRACT_VERSION,
  kind:String(kind),
  eventId:context.eventId||createId('evt'),
  occurredAt:context.occurredAt||nowIso(),
  producer:{
   runtime:context.producer&&context.producer.runtime||'lab',
   module:context.producer&&context.producer.module||'stx-contracts',
   version:context.producer&&context.producer.version||undefined
  },
  correlationId:context.correlationId||createId('cor'),
  payload:payload
 };
 [
  'causationId','workspaceId','playlistId','providerId','sourceId',
  'resourceId','requestId','playbackSessionId'
 ].forEach(function(key){
  if(isNonEmptyString(context[key]))event[key]=context[key];
 });
 return event;
}
function validateRecord(record,expectedKind){
 var errors=[];
 if(!isObject(record))return {valid:false,errors:['record must be an object']};
 if(record.contract!==CONTRACT)errors.push('contract must be stx');
 if(record.contractVersion!==CONTRACT_VERSION)errors.push('unsupported contractVersion');
 if(!isNonEmptyString(record.kind))errors.push('kind is required');
 if(expectedKind&&record.kind!==expectedKind)errors.push('kind does not match expected kind');
 if(!isNonEmptyString(record.id))errors.push('id is required');
 if(record.schemaVersion!==1)errors.push('unsupported schemaVersion');
 if(!Number.isInteger(record.revision)||record.revision<1)errors.push('revision must be a positive integer');
 if(!isNonEmptyString(record.createdAt))errors.push('createdAt is required');
 if(!isNonEmptyString(record.updatedAt))errors.push('updatedAt is required');
 if(!isObject(record.data))errors.push('data must be an object');
 return {valid:errors.length===0,errors:errors};
}
function validateEvent(event,expectedKind){
 var errors=[];
 if(!isObject(event))return {valid:false,errors:['event must be an object']};
 if(event.contract!==CONTRACT)errors.push('contract must be stx');
 if(event.contractVersion!==CONTRACT_VERSION)errors.push('unsupported contractVersion');
 if(!isNonEmptyString(event.kind))errors.push('kind is required');
 if(expectedKind&&event.kind!==expectedKind)errors.push('kind does not match expected kind');
 if(!isNonEmptyString(event.eventId))errors.push('eventId is required');
 if(!isNonEmptyString(event.occurredAt))errors.push('occurredAt is required');
 if(!isNonEmptyString(event.correlationId))errors.push('correlationId is required');
 if(!isObject(event.producer))errors.push('producer is required');
 else{
  if(['browser','worker','lab'].indexOf(event.producer.runtime)===-1)errors.push('producer.runtime is invalid');
  if(!isNonEmptyString(event.producer.module))errors.push('producer.module is required');
 }
 if(!isObject(event.payload))errors.push('payload must be an object');
 return {valid:errors.length===0,errors:errors};
}
function redactLocation(value){
 if(!isNonEmptyString(value))return null;
 try{
  var url=new URL(value);
  var path=url.pathname||'/';
  var segments=path.split('/').filter(Boolean);
  var last=segments.length?segments[segments.length-1]:'';
  var extension=(last.indexOf('.')!==-1?last.split('.').pop():'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8);
  var fingerprint='segments:'+segments.length+(extension?';ext:'+extension:'');
  return {
   scheme:url.protocol.replace(':',''),
   host:url.host,
   pathFingerprint:fingerprint,
   queryKeys:Array.from(url.searchParams.keys()).filter(function(key,index,all){return all.indexOf(key)===index;}).sort(),
   redaction:'partial'
  };
 }catch(error){
  return {redaction:'full',queryKeys:[]};
 }
}
return {
 contract:CONTRACT,
 contractVersion:CONTRACT_VERSION,
 recordKinds:RECORD_KINDS.slice(),
 createId:createId,
 createRecord:createRecord,
 createEvent:createEvent,
 validateRecord:validateRecord,
 validateEvent:validateEvent,
 redactLocation:redactLocation
};
});
