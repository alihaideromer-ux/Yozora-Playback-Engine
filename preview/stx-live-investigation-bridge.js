(function(root){
'use strict';
if(!root.STXEvidenceIntelligence||!root.STXLiveInvestigation)throw new Error('STX evidence and live investigation modules must load before the bridge.');
var original=root.STXEvidenceIntelligence.process;
if(original.__stxLiveBridge)return;
var wrapped=function(repository,workspaceId,playlistId,imported){
 return original(repository,workspaceId,playlistId,imported).then(function(report){
  return root.STXLiveInvestigation.process(repository,workspaceId,playlistId,report).then(function(artifacts){report.automation=artifacts;report.findings=(report.findings||[]).concat(artifacts.findings||[]);report.diagnosticCount=(Number(report.diagnosticCount)||0)+(artifacts.findings||[]).length;if(artifacts.createdOrUpdated)report.summary.push('Automatically generated '+artifacts.mechanisms.length+' mechanism profile(s), '+artifacts.strategies.length+' investigation strategy/strategies, and '+artifacts.regressionTests.length+' regression test draft(s).');return report;});
 });
};
wrapped.__stxLiveBridge=true;
root.STXEvidenceIntelligence.process=wrapped;
})(typeof window!=='undefined'?window:globalThis);