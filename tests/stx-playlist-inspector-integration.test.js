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
['discover','understand','analyze','normalize','diagnose','test','play','validate','reuse'].forEach(function(step){assert(html.indexOf(step+":{target:")!==-1,'guided step '+step+' must have a navigation destination');});
assert(html.includes("document.createElement('button')"),'guided steps must be accessible clickable buttons');
assert(html.includes('stxNavigateWorkflowStage(stage.id)'),'guided step click must navigate to its destination');
assert(html.includes('stx-workspace-status[data-state="pending"]'),'pending validation must have a distinct visual state');
assert(html.includes("result.summary.pending?'pending':'good'"),'pending validation must never be marked successful');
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
 'STXPlaylistIngestion.ingestParsedPlaylist','STXProviderRegistry.registerProvider','STXProviderRegistry.linkSourceProvider','STXTestData.seed','STXGuidedWorkflow.run','STXGuidedWorkflow.runForPlaylist','STXGuidedWorkflow.runChecks','STXEvidenceBridge.create','stxLoadCaptures','stxLinkCapture','stxEvidenceStatus','stxStartPlaybackSession','stxRecordPlaybackSignal','stxRecordFinding','STXGuidedWorkflow.runForPlaylist(stxRepository(),playlistId)','stxRenderGuidedWorkflow(workflow)','quality-switched','level-switched','stxRunChecks','stxCheckResults','stxGuidedWorkflow','stxWorkflowStages','stxTestScenario','stxLoadTestScenario','stxRegisterProvider','stxAuthMode','stxValidity','stxAuthorization','stxDelivery','stxPlaylistKind','stxProviderConfidence','evidenceRecords','evidenceRefs','lastInspectedPlaylist'
].forEach(function(marker){
 assert(html.indexOf(marker)!==-1,'missing Playlist Inspector → STX integration marker: '+marker);
});
var scripts=html.match(/<script>([\s\S]*?)<\/script>/g)||[];
assert(scripts.length>0,'expected inline application script');
var appScript=scripts[scripts.length-1].replace(/^<script>/,'').replace(/<\/script>$/,'');
new vm.Script(appScript,{filename:'preview/index.html:inline-script'});
console.log('STX Playlist Inspector integration checks passed.');

(async function(){
 var expected='01'+'00'.repeat(31),linkCalls=0;
 var bridge=EvidenceBridge.create({
  indexedDB:{open:function(){}},
  crypto:{subtle:{digest:function(){var bytes=new Uint8Array(32);bytes[0]=1;return Promise.resolve(bytes.buffer);}}},
  repository:{linkInvestigationCapture:function(input){linkCalls++;return Promise.resolve({capture:{id:'cap_linked'},evidenceParts:input.parts,alreadyLinked:false});}}
 });
 var capture={id:'capture-1',investigationId:'investigation-1',label:'Verified'};
 var part={id:'part-1',captureId:'capture-1',partNumber:1,totalParts:1,byteLength:8,digest:expected,payload:new ArrayBuffer(8)};
 var result=await bridge.link({workspaceId:'ws_1',playlistId:'pl_1',captureId:'capture-1',captures:[capture],investigations:[{id:'investigation-1'}],parts:[part]});
 assert.strictEqual(result.capture.id,'cap_linked');
 assert.strictEqual(linkCalls,1);
 await assert.rejects(bridge.link({workspaceId:'ws_1',playlistId:'pl_1',captureId:'capture-1',captures:[Object.assign({},capture,{expectedPartCount:2})],investigations:[{id:'investigation-1'}],parts:[part]}),/Capture is incomplete/);
 await assert.rejects(bridge.link({workspaceId:'ws_1',playlistId:'pl_1',captureId:'capture-1',captures:[capture],investigations:[{id:'investigation-1'}],parts:[Object.assign({},part,{partNumber:2})]}),/numbering is inconsistent/);
 await assert.rejects(bridge.link({workspaceId:'ws_1',playlistId:'pl_1',captureId:'capture-1',captures:[capture],investigations:[{id:'investigation-1'}],parts:[Object.assign({},part,{digest:'ff'.repeat(32)})]}),/SHA-256 mismatch/);
 assert.strictEqual(linkCalls,1,'digest mismatch must prevent creating a link');
 console.log('STX evidence bridge integrity tests passed.');
})().catch(function(error){console.error(error);process.exitCode=1;});

