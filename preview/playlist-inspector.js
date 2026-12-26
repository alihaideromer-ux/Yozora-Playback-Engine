(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.YozoraPlaylistInspector=factory();
})(typeof window!=='undefined'?window:this,function(){
'use strict';
function attributes(line){
 var result={},pattern=/([A-Z0-9-]+)=("(?:[^"]*)"|[^,]*)/gi,match;
 while((match=pattern.exec(line))){var value=match[2];result[match[1].toUpperCase()]=value.charAt(0)==='"'?value.slice(1,-1):value;}
 return result;
}
function absolute(base,value){
 if(!value)return '';
 try{return new URL(value,base).toString();}catch(error){return value;}
}
function parse(text,baseUrl){
 var raw=String(text||'').replace(/^\uFEFF/,'').replace(/\r/g,'');
 var lines=raw.split('\n').map(function(line){return line.trim();}).filter(function(line){return line.length>0;});
 if(!lines.length||lines[0]!=='#EXTM3U')throw new Error('The response is not a valid HLS playlist (missing #EXTM3U).');
 var variants=[],renditions=[],segments=[],keys=[],maps=[],pendingVariant=null,pendingDuration=null,pendingTitle='',pendingRange='',sequence=0,discontinuities=0;
 var metadata={targetDuration:null,mediaSequence:0,playlistType:'',version:null,independentSegments:false,endList:false,hasProgramDateTime:false};
 lines.forEach(function(line){
  if(line.indexOf('#EXT-X-STREAM-INF:')===0){pendingVariant=attributes(line.slice(18));return;}
  if(line.indexOf('#EXT-X-MEDIA:')===0){var media=attributes(line.slice(13));renditions.push({type:media.TYPE||'',groupId:media['GROUP-ID']||'',name:media.NAME||'',language:media.LANGUAGE||'',default:media.DEFAULT==='YES',autoselect:media.AUTOSELECT==='YES',forced:media.FORCED==='YES',channels:media.CHANNELS||'',uri:absolute(baseUrl,media.URI||'')});return;}
  if(line.indexOf('#EXTINF:')===0){var ext=line.slice(8).split(',');pendingDuration=Number(ext[0]);pendingTitle=ext.slice(1).join(',');return;}
  if(line.indexOf('#EXT-X-BYTERANGE:')===0){pendingRange=line.slice(17);return;}
  if(line.indexOf('#EXT-X-TARGETDURATION:')===0){metadata.targetDuration=Number(line.slice(22));return;}
  if(line.indexOf('#EXT-X-MEDIA-SEQUENCE:')===0){metadata.mediaSequence=Number(line.slice(22))||0;sequence=metadata.mediaSequence;return;}
  if(line.indexOf('#EXT-X-PLAYLIST-TYPE:')===0){metadata.playlistType=line.slice(21);return;}
  if(line.indexOf('#EXT-X-VERSION:')===0){metadata.version=Number(line.slice(15));return;}
  if(line==='#EXT-X-INDEPENDENT-SEGMENTS'){metadata.independentSegments=true;return;}
  if(line==='#EXT-X-ENDLIST'){metadata.endList=true;return;}
  if(line.indexOf('#EXT-X-PROGRAM-DATE-TIME:')===0){metadata.hasProgramDateTime=true;return;}
  if(line.indexOf('#EXT-X-DISCONTINUITY')===0){discontinuities++;return;}
  if(line.indexOf('#EXT-X-KEY:')===0){var key=attributes(line.slice(11));keys.push({method:key.METHOD||'',uri:absolute(baseUrl,key.URI||''),iv:key.IV||'',keyFormat:key.KEYFORMAT||''});return;}
  if(line.indexOf('#EXT-X-MAP:')===0){var map=attributes(line.slice(11));maps.push({uri:absolute(baseUrl,map.URI||''),byterange:map.BYTERANGE||''});return;}
  if(line.charAt(0)==='#')return;
  if(pendingVariant){var v=pendingVariant;variants.push({bandwidth:Number(v.BANDWIDTH)||0,averageBandwidth:Number(v['AVERAGE-BANDWIDTH'])||0,resolution:v.RESOLUTION||'',width:Number((v.RESOLUTION||'').split('x')[0])||0,height:Number((v.RESOLUTION||'').split('x')[1])||0,codecs:v.CODECS||'',frameRate:Number(v['FRAME-RATE'])||0,audioGroup:v.AUDIO||'',subtitleGroup:v.SUBTITLES||'',uri:absolute(baseUrl,line)});pendingVariant=null;return;}
  if(pendingDuration!==null){segments.push({sequence:sequence++,duration:isFinite(pendingDuration)?pendingDuration:0,title:pendingTitle,uri:absolute(baseUrl,line),byterange:pendingRange,discontinuityBefore:discontinuities>0});pendingDuration=null;pendingTitle='';pendingRange='';discontinuities=0;}
 });
 return {kind:variants.length?'master':'media',metadata:metadata,variants:variants,renditions:renditions,segments:segments,keys:keys,maps:maps,lineCount:lines.length,raw:raw};
}
return {parse:parse};
});
