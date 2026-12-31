'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var path=require('path');
var page=fs.readFileSync(path.join(__dirname,'../preview/provider-workspace.html'),'utf8');
var scripts=[],match,pattern=/<script>([\s\S]*?)<\/script>/gi;
while((match=pattern.exec(page)))scripts.push(match[1]);
assert.strictEqual(scripts.length,1,'Provider Workspace has one inline application script');
scripts.forEach(function(source,index){new vm.Script(source,{filename:'provider-workspace.html:inline-'+index});});
['STXWorkspaceRepository.createRepository','repo.listPlaylists()','repo.openWorkspace(workspaceId)','kind===\'provider\'','provider-profile.html','stxSelectedPlaylistId','confidenceFilter','search'].forEach(function(token){
 assert.ok(page.indexOf(token)!==-1,'Provider Workspace includes '+token);
});
console.log('Provider Workspace page tests passed.');
