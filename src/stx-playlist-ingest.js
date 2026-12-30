(function(root,factory){
'use strict';
var Contracts=null;
if(typeof module==='object'&&module.exports){
 Contracts=require('./stx-contracts');
 module.exports=factory(Contracts);
}else{
 root.STXPlaylistIngestion=factory(root.STXContracts);
}
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(Contracts){
'use strict';
if(!Contracts)throw new Error('STXContracts must be loaded before playlist ingestion.');
function isObject(value){return !!value&&typeof value==='object'&&!Array.isArray(value);}
function isDigest(value){return typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);}
function list(value){return Array.isArray(value)?value:[];}
function resourceRecord(workspaceId,playlistId,entry,role,format){
 var uri=entry&&entry.uri||'';
 var attributes={};
 if(role==='variant'){
  attributes.bandwidth=Number(entry.bandwidth)||0;
  attributes.averageBandwidth=Number(entry.averageBandwidth)||0;
  attributes.resolution=String(entry.resolution||'');
  attributes.codecs=String(entry.codecs||'');
  attributes.frameRate=Number(entry.frameRate)||0;
  attributes.audioGroup=String(entry.audioGroup||'');
  attributes.subtitleGroup=String(entry.subtitleGroup||'');
 }else if(role==='rendition'){
  attributes.type=String(entry.type||'');
  attributes.groupId=String(entry.groupId||'');
  attributes.name=String(entry.name||'');
  attributes.language=String(entry.language||'');
  attributes.default=!!entry.default;
  attributes.autoselect=!!entry.autoselect;
  attributes.forced=!!entry.forced;
  attributes.channels=String(entry.channels||'');
 }else if(role==='segment'){
  attributes.sequence=Number(entry.sequence)||0;
  attributes.duration=Number(entry.duration)||0;
  attributes.title=String(entry.title||'');
  attributes.byterange=String(entry.byterange||'');
  attributes.discontinuityBefore=!!entry.discontinuityBefore;
 }else if(role==='key'){
  attributes.method=String(entry.method||'');
  attributes.keyFormat=String(entry.keyFormat||'');
 }else if(role==='map'){
  attributes.byterange=String(entry.byterange||'');
 }
 return Contracts.createRecord('resource',{
  workspaceId:workspaceId,
  playlistId:playlistId,
  role:role,
  format:format,
  location:uri?Contracts.redactLocation(uri):null,
  status:'referenced',
  attributes:attributes
 });
}
function ingestParsedPlaylist(repository,input){
 input=input||{};
 if(!repository||typeof repository.openWorkspace!=='function'||typeof repository.saveRecords!=='function'||typeof repository.appendEvent!=='function'){
  return Promise.reject(new TypeError('A compatible STX workspace repository is required.'));
 }
 if(!input.workspaceId||!input.playlistId)return Promise.reject(new TypeError('Workspace and playlist IDs are required.'));
 if(!isObject(input.parsed)||['master','media'].indexOf(input.parsed.kind)===-1){
  return Promise.reject(new TypeError('A parsed HLS master or media playlist is required.'));
 }
 var sourceInput=input.source||{};
 if(!isObject(sourceInput)||typeof sourceInput.url!=='string'||!sourceInput.url.trim()){
  return Promise.reject(new TypeError('A source URL is required to establish playlist provenance.'));
 }
 if(input.inputDigest!==undefined&&input.inputDigest!==null&&!isDigest(input.inputDigest)){
  return Promise.reject(new TypeError('inputDigest must be a SHA-256 hex digest.'));
 }
 if(input.inputByteLength!==undefined&&(!Number.isInteger(input.inputByteLength)||input.inputByteLength<0)){
  return Promise.reject(new TypeError('inputByteLength must be a non-negative integer.'));
 }
 return repository.openWorkspace(input.workspaceId).then(function(opened){
  var workspace=opened.workspace;
  var playlist=(opened.playlists||[]).filter(function(record){return record.id===input.playlistId;})[0];
  if(!playlist)throw new Error('Playlist does not belong to the selected workspace.');
  var timestamp=new Date().toISOString();
  var format='hls';
  var source=Contracts.createRecord('source',{
   workspaceId:workspace.id,
   playlistId:playlist.id,
   providerId:sourceInput.providerId||null,
   mediaType:'application/vnd.apple.mpegurl',
   deliveryMode:String(sourceInput.deliveryMode||'unknown'),
   location:Contracts.redactLocation(sourceInput.url),
   observedAt:timestamp,
   status:'resolved',
   provenance:String(sourceInput.provenance||'playlist-ingestion')
  });
  var resources=[];
  list(input.parsed.variants).forEach(function(entry){resources.push(resourceRecord(workspace.id,playlist.id,entry,'variant',format));});
  list(input.parsed.renditions).forEach(function(entry){resources.push(resourceRecord(workspace.id,playlist.id,entry,'rendition',format));});
  list(input.parsed.segments).forEach(function(entry){resources.push(resourceRecord(workspace.id,playlist.id,entry,'segment',format));});
  list(input.parsed.keys).forEach(function(entry){resources.push(resourceRecord(workspace.id,playlist.id,entry,'key',format));});
  list(input.parsed.maps).forEach(function(entry){resources.push(resourceRecord(workspace.id,playlist.id,entry,'map',format));});
  var analysis=Contracts.createRecord('analysis',{
   workspaceId:workspace.id,
   playlistId:playlist.id,
   parser:{id:String(input.parserId||'YozoraPlaylistInspector'),version:String(input.parserVersion||'unknown')},
   inputDigest:input.inputDigest||null,
   inputByteLength:input.inputByteLength===undefined?null:input.inputByteLength,
   status:'complete',
   result:{
    kind:input.parsed.kind,
    lineCount:Number(input.parsed.lineCount)||0,
    targetDuration:input.parsed.metadata&&input.parsed.metadata.targetDuration||null,
    mediaSequence:input.parsed.metadata&&Number(input.parsed.metadata.mediaSequence)||0,
    variantCount:list(input.parsed.variants).length,
    renditionCount:list(input.parsed.renditions).length,
    segmentCount:list(input.parsed.segments).length,
    keyCount:list(input.parsed.keys).length,
    mapCount:list(input.parsed.maps).length,
    endList:!!(input.parsed.metadata&&input.parsed.metadata.endList)
   }
  });
  var nextPlaylist=Object.assign({},playlist,{
   revision:playlist.revision+1,updatedAt:timestamp,
   data:Object.assign({},playlist.data,{
    format:format,
    role:input.parsed.kind,
    lifecycle:'analyzed',
    sourceId:source.id,
    providerId:sourceInput.providerId||playlist.data.providerId||null,
    resourceIds:resources.map(function(record){return record.id;}),
    analysisIds:(playlist.data.analysisIds||[]).concat([analysis.id]),
    canonicalFingerprint:input.inputDigest||playlist.data.canonicalFingerprint||null,
    lastAnalyzedAt:timestamp
   })
  });
  var nextWorkspace=Object.assign({},workspace,{
   revision:workspace.revision+1,updatedAt:timestamp,
   data:Object.assign({},workspace.data,{
    sourceIds:(workspace.data.sourceIds||[]).concat([source.id]),
    providerIds:sourceInput.providerId?(workspace.data.providerIds||[]).concat([sourceInput.providerId]):(workspace.data.providerIds||[]),
    lastActivityAt:timestamp
   })
  });
  var records=[nextWorkspace,nextPlaylist,source].concat(resources,[analysis]);
  var correlationId=Contracts.createId('cor');
  return repository.saveRecords(records).then(function(saved){
   var ingested=Contracts.createEvent('playlist.ingested',{
    format:format,role:input.parsed.kind,resourceCount:resources.length,analysisId:analysis.id
   },{
    correlationId:correlationId,workspaceId:workspace.id,playlistId:playlist.id,
    providerId:sourceInput.providerId,sourceId:source.id,
    producer:{runtime:'lab',module:'stx-playlist-ingestion',version:'1'}
   });
   return repository.appendEvent(ingested).then(function(){
    var analyzed=Contracts.createEvent('playlist.analyzed',{
     analysisId:analysis.id,inputDigest:input.inputDigest||null,
     resourceCount:resources.length,parserVersion:String(input.parserVersion||'unknown')
    },{
     correlationId:correlationId,causationId:ingested.eventId,
     workspaceId:workspace.id,playlistId:playlist.id,
     providerId:sourceInput.providerId,sourceId:source.id,
     producer:{runtime:'lab',module:'stx-playlist-ingestion',version:'1'}
    });
    return repository.appendEvent(analyzed).then(function(){
     return {workspace:nextWorkspace,playlist:nextPlaylist,source:source,resources:resources,analysis:analysis,events:[ingested,analyzed],savedRecords:saved};
    });
   });
  });
 });
}
return {ingestParsedPlaylist:ingestParsedPlaylist};
});
