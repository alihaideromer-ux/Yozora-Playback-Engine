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
  ['mount','load','setQuality','setAudioTrack','setSubtitleTrack','recover','reload','getVideo','destroy'].forEach(function(method){
    assert.strictEqual(typeof Player.prototype[method],'function',method+' should be public');
  });
});
test('core exposes HLS capabilities required by integrations',function(){
  ['loadCandidates','load','setQuality','setAudioTrack','setSubtitleTrack','recover','reload','destroyAll'].forEach(function(method){
    assert.ok(engine.indexOf('YozoraHLSPlayer.prototype.'+method)!==-1,method+' should exist');
  });
});
