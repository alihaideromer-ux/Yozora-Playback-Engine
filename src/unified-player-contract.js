(function(root,factory){
'use strict';
var api=factory();
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.YozoraPlayerContract=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
var VERSION=1;
var PLAYER_TYPES=['hls','progressive','youtube-embed'];
var EVIDENCE_STATES=['unknown','catalogue-declared','track-observed','playback-verified'];
var AVAILABILITY=['available','unavailable','region-restricted','access-required','unknown'];
function object(value){return !!value&&typeof value==='object'&&!Array.isArray(value);}
function string(value){return typeof value==='string'&&value.trim().length>0;}
function safeHttpUrl(value){
 if(!string(value))return false;
 try{var url=new URL(value);return (url.protocol==='https:'||url.protocol==='http:')&&!url.username&&!url.password;}catch(error){return false;}
}
function validate(descriptor){
 var errors=[];
 if(!object(descriptor))return {valid:false,errors:['descriptor must be an object']};
 if(descriptor.contract!=='yozora-player')errors.push('contract must be yozora-player');
 if(descriptor.contractVersion!==VERSION)errors.push('unsupported contractVersion');
 if(!string(descriptor.id))errors.push('id is required');
 if(!object(descriptor.identity))errors.push('identity is required');
 else{
  if(!string(descriptor.identity.canonicalId))errors.push('identity.canonicalId is required');
  if(!string(descriptor.identity.title))errors.push('identity.title is required');
  var scope=descriptor.identity.scope||'episode';
  if(['series','season','episode'].indexOf(scope)===-1)errors.push('identity.scope is invalid');
  if(scope!=='series'&&(!Number.isInteger(descriptor.identity.season)||descriptor.identity.season<1))errors.push('identity.season must be a positive integer');
  if(scope==='episode'&&(!Number.isInteger(descriptor.identity.episode)||descriptor.identity.episode<1))errors.push('identity.episode must be a positive integer');
 }
 if(PLAYER_TYPES.indexOf(descriptor.playerType)===-1)errors.push('playerType is unsupported');
 if(!object(descriptor.audio))errors.push('audio is required');
 else{
  if(!string(descriptor.audio.language))errors.push('audio.language is required');
  if(!string(descriptor.audio.mode))errors.push('audio.mode is required');
  if(!string(descriptor.audio.evidenceState)||EVIDENCE_STATES.indexOf(descriptor.audio.evidenceState)===-1)errors.push('audio.evidenceState is invalid');
  if(descriptor.audio.mode==='hi'&&['hi','hin'].indexOf(String(descriptor.audio.language||'').toLowerCase())===-1)errors.push('Hindi mode requires Hindi language metadata');
 }
 if(!object(descriptor.availability)||AVAILABILITY.indexOf(descriptor.availability.state)===-1)errors.push('availability.state is invalid');
 if(descriptor.playerType==='youtube-embed'){
  if(!descriptor.external||descriptor.external.platform!=='youtube')errors.push('YouTube player requires external.platform=youtube');
  var videoId=String(descriptor.external&&descriptor.external.videoId||''),playlistId=String(descriptor.external&&descriptor.external.playlistId||'');
  if(videoId&&!/^[A-Za-z0-9_-]{11}$/.test(videoId))errors.push('YouTube videoId must be 11 characters');
  if(playlistId&&!/^[A-Za-z0-9_-]{10,}$/.test(playlistId))errors.push('YouTube playlistId is invalid');
  if(!videoId&&!playlistId)errors.push('YouTube player requires videoId or playlistId');
  if(descriptor.source)errors.push('external players must not provide a normalized HLS/MP4 source');
 }else{
  if(!object(descriptor.source))errors.push('HLS/progressive players require source metadata');
  else{
   if(!safeHttpUrl(descriptor.source.url))errors.push('source.url must be a credential-free HTTP(S) URL');
   if(descriptor.playerType==='hls'&&descriptor.source.type!=='hls')errors.push('hls player requires source.type=hls');
   if(descriptor.playerType==='progressive'&&descriptor.source.type!=='mp4')errors.push('progressive player requires source.type=mp4');
  }
  if(descriptor.external)errors.push('normalized media players must not provide external player metadata');
 }
 if(descriptor.audio&&descriptor.audio.evidenceState==='playback-verified'&&!string(descriptor.audio.verifiedAt))errors.push('playback-verified audio requires verifiedAt');
 return {valid:errors.length===0,errors:errors};
}
function create(input){
 if(!object(input))throw new TypeError('Player descriptor input must be an object.');
 var descriptor={contract:'yozora-player',contractVersion:VERSION,id:String(input.id||''),identity:input.identity,audio:input.audio,availability:input.availability,playerType:input.playerType};
 if(input.source)descriptor.source=input.source;
 if(input.external)descriptor.external=input.external;
 if(input.provider)descriptor.provider=input.provider;
 if(input.lifecycle)descriptor.lifecycle=input.lifecycle;
 var result=validate(descriptor);
 if(!result.valid)throw new TypeError('Invalid Yozora player descriptor: '+result.errors.join('; '));
 return descriptor;
}
return {contract:'yozora-player',version:VERSION,playerTypes:PLAYER_TYPES.slice(),evidenceStates:EVIDENCE_STATES.slice(),availabilityStates:AVAILABILITY.slice(),validate:validate,create:create};
});
