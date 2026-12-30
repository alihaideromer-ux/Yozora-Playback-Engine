(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports){module.exports=factory(require('../src/stx-contracts'),require('../src/stx-playlist-ingestion'),require('../src/stx-provider-registry'),require('./playlist-inspector'));}
else root.STXTestData=factory(root.STXContracts,root.STXPlaylistIngestion,root.STXProviderRegistry,root.YozoraPlaylistInspector);
})(typeof window!=='undefined'?window:globalThis,function(Contracts,Ingestion,Registry,Inspector){
'use strict';
if(!Contracts||!Ingestion||!Registry)throw new Error('STX core modules must load before test data.');
var scenarios=[
 {id:'public-static',name:'Public · static multi-variant',provider:'Demo Public CDN',classification:{authMode:'public',validity:'persistent',authorization:'public',delivery:'direct',playlist:'multi-variant'},confidence:'medium',description:'Public master playlist with two quality variants and audio rendition.',manifest:'#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360\n360/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2400000,RESOLUTION=1280x720\n720/index.m3u8\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="English",LANGUAGE="en",DEFAULT=YES,AUTOSELECT=YES,URI="audio/en.m3u8"\n'},
 {id:'token-expiring',name:'Token · expiring media playlist',provider:'Demo Token Stream',classification:{authMode:'token',validity:'expirable',authorization:'signed',delivery:'proxy',playlist:'static'},confidence:'medium',description:'Signed-token source with finite media segments and end marker.',manifest:'#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\n#EXT-X-MEDIA-SEQUENCE:40\n#EXTINF:6.000,Opening\nseg-40.ts\n#EXTINF:5.920,Scene\nseg-41.ts\n#EXTINF:5.840,Ending\nseg-42.ts\n#EXT-X-ENDLIST\n'},
 {id:'session-header',name:'Session · header-dependent delivery',provider:'Demo Session Gateway',classification:{authMode:'session',validity:'renewable',authorization:'header-bound',delivery:'header-dependent',playlist:'dynamic'},confidence:'low',description:'Synthetic session-gated dynamic playlist; header dependency is a test label.',manifest:'#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\n#EXT-X-MEDIA-SEQUENCE:900\n#EXTINF:6.000,Live segment\nlive-900.ts\n#EXTINF:6.000,Live segment\nlive-901.ts\n'},
 {id:'encrypted-hls',name:'Encrypted · rotating key declarations',provider:'Demo Encrypted Origin',classification:{authMode:'token',validity:'renewable',authorization:'signed',delivery:'proxy',playlist:'encrypted'},confidence:'low',description:'Synthetic AES-128 key declaration and initialization map.',manifest:'#EXTM3U\n#EXT-X-VERSION:6\n#EXT-X-TARGETDURATION:6\n#EXT-X-KEY:METHOD=AES-128,URI="keys/key-01.bin"\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:6.000,Encrypted segment\nchunk-01.m4s\n#EXT-X-ENDLIST\n'}
];
function list(){return scenarios.map(function(s){return {id:s.id,name:s.name,description:s.description,provider:s.provider};});}
function get(id){return scenarios.filter(function(s){return s.id===id;})[0]||null;}
function seed(repository,id){
 var scenario=get(id);
 if(!scenario)return Promise.reject(new Error('Unknown STX test scenario: '+id));
 if(!Inspector||typeof Inspector.parse!=='function')return Promise.reject(new Error('Playlist Inspector is unavailable.'));
 var parsed=Inspector.parse(scenario.manifest,'https://'+id+'.fixtures.yozora.invalid/master.m3u8');
 return repository.createWorkspace({title:'[TEST] '+scenario.name,description:'Synthetic STX test workspace · '+scenario.description,format:'hls',playlistTitle:scenario.name}).then(function(created){
  return Ingestion.ingestParsedPlaylist(repository,{workspaceId:created.workspace.id,playlistId:created.playlist.id,source:{url:'https://'+id+'.fixtures.yozora.invalid/master.m3u8?demo_token=synthetic',deliveryMode:'proxy',provenance:'stx-test-data-library'},parsed:parsed,parserId:'YozoraPlaylistInspector',parserVersion:'synthetic-fixture-v1'}).then(function(ingested){
   return Registry.registerProvider(repository,{workspaceId:created.workspace.id,name:scenario.provider,providerKey:scenario.provider,classification:scenario.classification,confidence:scenario.confidence,evidenceRefs:[ingested.analysis.id]}).then(function(registered){
    return Registry.linkSourceProvider(repository,{workspaceId:created.workspace.id,playlistId:created.playlist.id,sourceId:ingested.source.id,providerId:registered.provider.id,confidence:scenario.confidence}).then(function(linked){
     var finding=Contracts.createRecord('finding',{workspaceId:created.workspace.id,playlistId:created.playlist.id,providerId:registered.provider.id,analysisId:ingested.analysis.id,category:'provider-profile',severity:'informational',status:'open',title:scenario.name+' scenario loaded',description:scenario.description+' This is synthetic test data, not a live provider observation.',evidenceRefs:[ingested.analysis.id]});
     return repository.saveRecord(finding).then(function(savedFinding){
      var next=Object.assign({},linked.playlist,{revision:linked.playlist.revision+1,updatedAt:new Date().toISOString(),data:Object.assign({},linked.playlist.data,{findingIds:(linked.playlist.data.findingIds||[]).concat([savedFinding.id]),lifecycle:'analyzed'})});
      return repository.saveRecord(next).then(function(){
       return {scenario:scenario,workspace:created.workspace,playlist:next,provider:linked.provider,source:linked.source,analysis:ingested.analysis,resources:ingested.resources,finding:savedFinding};
      });
     });
    });
   });
  });
 });
}
return {list:list,get:get,seed:seed};
});