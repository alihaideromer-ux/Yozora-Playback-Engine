'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var engine=fs.readFileSync(__dirname+'/../src/core/hls-engine.js','utf8');
var sdk=fs.readFileSync(__dirname+'/../src/yozora-playback.js','utf8');
function test(name,fn){try{fn();process.stdout.write('✓ '+name+'\n');}catch(error){process.stderr.write('✗ '+name+'\n'+error.stack+'\n');process.exitCode=1;}}
test('engine and SDK scripts parse as classic browser scripts',function(){
  new vm.Script(engine,{filename:'hls-engine.js'});
  new vm.Script(sdk,{filename:'yozora-playback.js'});
});
test('SDK exposes a stable integration surface',function(){
  var context={window:{},document:{},console:console};
  vm.runInNewContext(engine,context);
  vm.runInNewContext(sdk,context);
  var Player=context.window.YozoraPlayback;
  assert.strictEqual(typeof Player,'function');
  ['mount','load','setQuality','setAudioTrack','setSubtitleTrack','recover','reload','getVideo','getPlayer','destroy'].forEach(function(method){
    assert.strictEqual(typeof Player.prototype[method],'function',method+' should be public');
  });
});
test('ArtPlayer is the default UI adapter and headless mode remains available',function(){
  assert.ok(sdk.indexOf('this.options.ui!==false')!==-1,'ArtPlayer should be enabled by default');
  assert.ok(sdk.indexOf('rootWindow.Artplayer')!==-1,'SDK should resolve the ArtPlayer global');
  assert.ok(sdk.indexOf('artplayerOptions')!==-1,'projects should be able to customize ArtPlayer');
  assert.ok(sdk.indexOf('this.options.ui!==false')!==-1,'ui:false should preserve the custom UI path');
});
test('core exposes HLS capabilities required by integrations',function(){
  ['loadCandidates','load','setQuality','setAudioTrack','setSubtitleTrack','recover','reload','destroyAll'].forEach(function(method){
    assert.ok(engine.indexOf('YozoraHLSPlayer.prototype.'+method)!==-1,method+' should exist');
  });
});
