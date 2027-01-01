const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = { console };
context.window = context;
vm.runInNewContext(fs.readFileSync(require.resolve("../src/yozora-playback.js"), "utf8"), context);
const YozoraPlayback = context.YozoraPlayback;

function makePlayer(source, currentTime) {
  const events = [];
  const player = new YozoraPlayback({ onEvent:(type, detail) => events.push({type,detail}) });
  player.engine = { source, sequence:1 };
  player.video = { currentTime };
  player.skipButton = {
    hidden:true,
    attrs:{},
    setAttribute(key,value){this.attrs[key]=value;},
    getAttribute(key){return this.attrs[key] || null;},
    removeAttribute(key){delete this.attrs[key];}
  };
  player.events = events;
  return player;
}

test("normalizes decimal clock timestamps and object/array intervals", () => {
  const player = makePlayer({},0);
  assert.deepEqual(JSON.parse(JSON.stringify(player.normalizeSkipInterval(["00:01:02.5","00:02:10"]))),{start:62.5,end:130});
  assert.deepEqual(JSON.parse(JSON.stringify(player.normalizeSkipInterval({start:75,end:110}))),{start:75,end:110});
  assert.equal(player.normalizeSkipInterval([0,0]),null);
});

test("shows the correct skip overlay only while playback is inside its interval", () => {
  const player = makePlayer({intro:[10,90],outro:{start:1200,end:1250}},30);
  player.refreshSkipControls(false);
  assert.equal(player.skipButton.hidden,false);
  assert.equal(player.skipButton.textContent,"Skip Intro");
  player.video.currentTime=100;
  player.refreshSkipControls(false);
  assert.equal(player.skipButton.hidden,true);
  player.video.currentTime=1210;
  player.refreshSkipControls(false);
  assert.equal(player.skipButton.textContent,"Skip Outro");
});

test("seeks to the interval end and emits skip-applied", () => {
  const player = makePlayer({intro:[10,90]},30);
  player.skipButton.hidden=false;
  player.skipButton.setAttribute("data-kind","intro");
  assert.equal(player.applySkip(),true);
  assert.equal(player.video.currentTime,90);
  assert.equal(player.events[0].type,"skip-applied");
  assert.equal(player.events[0].detail.kind,"intro");
});

test("does not mark a skip complete when the media seek fails", () => {
  const player = makePlayer({intro:[10,90]},30);
  Object.defineProperty(player.video,"currentTime",{get(){return 30;},set(){throw new Error("seek failed");}});
  player.skipButton.hidden=false;
  player.skipButton.setAttribute("data-kind","intro");
  assert.equal(player.applySkip(),false);
  assert.equal(player.skipApplied.intro,undefined);
  assert.equal(player.events[0].type,"skip-error");
});
