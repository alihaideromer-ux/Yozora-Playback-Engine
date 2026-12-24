import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const engine=fs.readFileSync(new URL("../src/core/hls-engine.js",import.meta.url),"utf8");
const sdk=fs.readFileSync(new URL("../src/yozora-playback.js",import.meta.url),"utf8");
test("engine and SDK scripts parse as classic browser scripts",()=>{
  new vm.Script(engine,{filename:"hls-engine.js"});
  new vm.Script(sdk,{filename:"yozora-playback.js"});
});
test("SDK exposes a stable integration surface",()=>{
  const context={window:{},document:{},console};
  vm.runInNewContext(engine,context);
  vm.runInNewContext(sdk,context);
  const Player=context.window.YozoraPlayback;
  assert.equal(typeof Player,"function");
  for(const method of ["mount","load","setQuality","setAudioTrack","setSubtitleTrack","recover","reload","getVideo","destroy"])
    assert.equal(typeof Player.prototype[method],"function",method+" should be public");
});
test("core exposes HLS capabilities required by integrations",()=>{
  for(const method of ["loadCandidates","load","setQuality","setAudioTrack","setSubtitleTrack","recover","reload","destroyAll"])
    assert.ok(engine.includes("YozoraHLSPlayer.prototype."+method));
});
