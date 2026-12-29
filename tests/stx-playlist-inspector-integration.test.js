'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var html=fs.readFileSync(__dirname+'/../preview/index.html','utf8');
var requiredScripts=[
 '../src/stx-contracts.js',
 '../src/stx-workspace-repository.js',
 './stx-playlist-ingest.js',
 './stx-provider-registry.js',
 './playlist-inspector.js',
 './stx-test-data.js',
 './stx-guided-workflow.js',
 './stx-evidence-bridge.js'
];
assert(fs.existsSync(__dirname+'/../preview/stx-playlist-ingest.js'),'preview-local STX ingestion asset must exist');
assert(fs.existsSync(__dirname+'/../preview/stx-provider-registry.js'),'preview-local STX provider registry asset must exist');
assert(fs.existsSync(__dirname+'/../preview/stx-evidence-bridge.js'),'preview-local STX evidence bridge asset must exist');
var EvidenceBridge=require('../preview/stx-evidence-bridge');
assert.strictEqual(EvidenceBridge.databaseName,'yozora_investigation_lab_v1');
assert.strictEqual(typeof EvidenceBridge.create,'function');
var previous=-1;
requiredScripts.forEach(function(path){
 var index=html.indexOf('<script src="'+path+'"');
 assert(index!==-1,'missing script include: '+path);
 var tagEnd=html.indexOf('>',index);
 var close=html.indexOf('</script>',tagEnd);
 assert(tagEnd!==-1&&close!==-1,'script tag is incomplete: '+path);
 assert(index>previous,'STX dependencies and playlist inspector scripts must load in order');
 previous=index;
});
[
 'stxCreateWorkspace','stxOpenWorkspace','stxSaveInspection','stxPlaylistSelect','stxRefreshPlaylists','stxSelectPlaylist','stxCurrentPlaylistId','listPlaylists',
 'STXPlaylistIngestion.ingestParsedPlaylist','STXProviderRegistry.registerProvider','STXProviderRegistry.linkSourceProvider','STXTestData.seed','STXGuidedWorkflow.run','STXGuidedWorkflow.runForPlaylist','STXGuidedWorkflow.runChecks','STXEvidenceBridge.create','stxLoadCaptures','stxLinkCapture','stxEvidenceStatus','stxStartPlaybackSession','stxRecordPlaybackSignal','stxRunChecks','stxCheckResults','stxGuidedWorkflow','stxWorkflowStages','stxTestScenario','stxLoadTestScenario','stxRegisterProvider','lastInspectedPlaylist'
].forEach(function(marker){
 assert(html.indexOf(marker)!==-1,'missing Playlist Inspector → STX integration marker: '+marker);
});
var scripts=html.match(/<script>([\s\S]*?)<\/script>/g)||[];
assert(scripts.length>0,'expected inline application script');
var appScript=scripts[scripts.length-1].replace(/^<script>/,'').replace(/<\/script>$/,'');
new vm.Script(appScript,{filename:'preview/index.html:inline-script'});
console.log('STX Playlist Inspector integration checks passed.');
