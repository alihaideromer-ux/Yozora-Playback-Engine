'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var path=require('path');
var page=fs.readFileSync(path.join(__dirname,'../preview/provider-profile.html'),'utf8');
var scripts=[],match,pattern=/<script>([\s\S]*?)<\/script>/gi;
while((match=pattern.exec(page)))scripts.push(match[1]);
assert.strictEqual(scripts.length,1,'Provider Profile has one inline application script');
scripts.forEach(function(source,index){new vm.Script(source,{filename:'provider-profile.html:inline-'+index});});
[
 'Request intelligence','Most important first','Playback & playlists','Authentication & failures',
 'requestPriority','requestCategory','requestSort','requestClass','requestSearch',
 'safeRequestLocation','siteRelationships','Observed site relationships',
 'Why surfaced:','request-failed','request-detail'
].forEach(function(token){assert.ok(page.indexOf(token)!==-1,'Provider Profile includes '+token);});
assert.ok(page.indexOf("requestPanel.innerHTML='';")!==-1,'request list is cleared before empty-state rendering');
assert.ok(page.indexOf("extraFields=['classification','contentType','reason','description','bodyLength','segmentCount','totalDurationSeconds','playlistFingerprint']")!==-1,'request details use a safe diagnostic field allowlist');
assert.ok(page.indexOf('JSON.stringify(d.probeDetails')===-1,'request details never dump arbitrary probe payloads');
console.log('Provider Profile request intelligence tests passed.');
