'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var html=fs.readFileSync(require('path').join(__dirname,'../preview/index.html'),'utf8');
var connector=fs.readFileSync(require('path').join(__dirname,'../preview/stx-probe-connector.js'),'utf8');
var matches=[],pattern=/<script>([\s\S]*?)<\/script>/gi,match;
while((match=pattern.exec(html)))matches.push(match[1]);
assert.ok(matches.length,'preview index contains an inline application script');
matches.forEach(function(source,index){new vm.Script(source,{filename:'preview/index.html:inline-script-'+index});});
['stxRefreshTimeline','STXWorkspaceTimeline.selectEvents','STXWorkspaceTimeline.safeEvent','stxTimelineList'].forEach(function(token){assert.ok(html.indexOf(token)!==-1,'preview includes '+token);});
var rendererStart=html.indexOf('window.stxRenderEvidenceIntelligence=function(report){');
var rendererEnd=html.indexOf('window.stxRepository=stxRepository;',rendererStart);
assert.ok(rendererStart!==-1&&rendererEnd>rendererStart,'preview exposes the Probe evidence-intelligence renderer');
var renderer=html.slice(rendererStart,rendererEnd);
assert.ok(renderer.indexOf('var workspaceId=profile.record&&profile.record.data&&profile.record.data.workspaceId;')!==-1,
 'provider linked-evidence renderer resolves workspace identity from the current profile record');
assert.ok(renderer.indexOf('providerData')===-1,'provider renderer does not reference an out-of-scope providerData variable');
assert.ok(renderer.indexOf('window.__STXProviderProfileInventory')!==-1,
 'provider cards are retained in a workspace-scoped inventory across report refreshes');
assert.ok(renderer.indexOf('detailSection(')===-1&&renderer.indexOf('full.appendChild')===-1,
 'provider renderer owns its linked-evidence DOM and does not rely on undeclared page helpers');
assert.ok(connector.indexOf('PARTIAL SYNC')!==-1,'Probe connector reports partial delivery explicitly');
assert.ok(connector.indexOf('receiveResult.pending')!==-1,'Probe connector displays the remaining pending batch count');
console.log('STX preview inline script syntax tests passed.');