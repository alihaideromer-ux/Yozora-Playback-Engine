'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sourcePath = path.join(__dirname, '..', 'preview', 'stx-probe-connector.js');
const source = fs.readFileSync(sourcePath, 'utf8');
const documentListeners = {};
const windowListeners = {};
const document = {
  readyState: 'loading',
  hidden: false,
  addEventListener(name, callback) { documentListeners[name] = callback; },
  getElementById() { return null; }
};
const window = {
  addEventListener(name, callback) { windowListeners[name] = callback; }
};
vm.runInNewContext(source, {
  window, document, URL, Uint8Array, TextEncoder, crypto: {},
  sessionStorage: { getItem() { return ''; } },
  setTimeout, clearTimeout, console
}, { filename: sourcePath });

const delivery = window.STXProbeConnector;
assert.ok(delivery, 'connector exports delivery scheduling policy');
assert.strictEqual(delivery.nextPollDelay(true, 0), 1000, 'pending batches are drained quickly');
assert.strictEqual(delivery.nextPollDelay(false, 0), 2500, 'first empty check retains the existing responsive interval');
assert.strictEqual(delivery.nextPollDelay(false, 1), 5000, 'idle interval backs off');
assert.strictEqual(delivery.nextPollDelay(false, 2), 10000, 'idle interval backs off further');
assert.strictEqual(delivery.nextPollDelay(false, 3), 15000, 'idle interval caps at fifteen seconds');
assert.strictEqual(delivery.nextPollDelay(false, 20), 15000, 'idle interval remains capped');
assert.strictEqual(delivery.nextPollDelay(false, -5), 2500, 'invalid negative idle count uses the safe initial interval');
assert.ok(!source.includes('setInterval(poll,2500)'), 'fixed 2.5-second polling has been removed');
assert.ok(source.includes("document.addEventListener('visibilitychange'"), 'tab visibility controls polling');
assert.ok(source.includes("window.addEventListener('online'"), 'network recovery triggers an immediate check');
assert.ok(source.includes('window.STXProbeConnectivityAdapter.createReceiver'), 'delivery is routed through the independent connectivity adapter');
assert.ok(source.includes('await client.receive(async function(batch)'), 'the engine owns inbox retrieval and ACK after Lab import');
console.log('STX probe adaptive delivery tests passed.');
