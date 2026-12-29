'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var html=fs.readFileSync(__dirname+'/../preview/index.html','utf8');
var requiredScripts=[
 '../src/stx-contracts.js',
 '../src/stx-workspace-repository.js',
 './stx-playlist-ingest.js',
 './playlist-inspector.js'
];
assert(fs.existsSync(__dirname+'/../preview/stx-playlist-ingest.js'),'preview-local STX ingestion asset must exist');
var previous=-1;
requiredScripts.forEach(function(path){
 var scriptPattern=new RegExp('<script\\s+src="'+path.replace(/[.*+?^${}()|[\\]\\]/g,'\\var index=html.indexOf('<script src="'+path+'"></script>');')+'"[^>]*><\\/script>');
 var match=scriptPattern.exec(html);
 var index=match?match.index:-1;
 assert(index!==-1,'missing script include: '+path);
 assert(index>previous,'STX dependencies and playlist inspector scripts must load in order');
 previous=index;
});
[
 'stxCreateWorkspace','stxOpenWorkspace','stxSaveInspection',
 'STXPlaylistIngestion.ingestParsedPlaylist','lastInspectedPlaylist'
].forEach(function(marker){
 assert(html.indexOf(marker)!==-1,'missing Playlist Inspector → STX integration marker: '+marker);
});
var scripts=html.match(/<script>([\s\S]*?)<\/script>/g)||[];
assert(scripts.length>0,'expected inline application script');
var appScript=scripts[scripts.length-1].replace(/^<script>/,'').replace(/<\/script>$/,'');
new vm.Script(appScript,{filename:'preview/index.html:inline-script'});
console.log('STX Playlist Inspector integration checks passed.');
