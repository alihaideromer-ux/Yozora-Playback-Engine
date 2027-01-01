'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { InMemoryRelay } = require('../connectivity/testing/in-memory-relay');

const root = path.join(__dirname, '..');
const coreSource = fs.readFileSync(path.join(root, 'connectivity/core.js'), 'utf8');
const adapterSource = fs.readFileSync(path.join(root, 'preview/stx-probe-connectivity-adapter.js'), 'utf8');
const KEY = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGH';
const WORKSPACE = 'ws_0123456789abcdef';

async function run() {
  const browserWindow = { location: { origin: 'https://lab-preview.example.test' } };
  vm.runInNewContext(coreSource, { window: browserWindow }, { filename: 'connectivity/core.js' });
  assert.ok(browserWindow.STXConnectivity, 'core exposes a browser global without requiring CommonJS');
  vm.runInNewContext(adapterSource, { window: browserWindow }, { filename: 'preview/stx-probe-connectivity-adapter.js' });
  assert.strictEqual(typeof browserWindow.STXProbeConnectivityAdapter.createReceiver, 'function');

  const relay = new InMemoryRelay();
  await relay.pair(WORKSPACE, KEY);
  const sender = new browserWindow.STXConnectivity.ConnectivityEngine({
    transport: relay,
    key: KEY,
    expectedWorkspaceId: WORKSPACE,
    clientId: 'android-contract-test',
    environment: 'in-memory'
  });
  const batch = {
    batchId: 'lab-adapter-batch-0001',
    events: [{
      eventId: 'lab-adapter-event-0001',
      capturedAt: 1798651200000,
      sessionId: 'lab-adapter-session',
      type: 'API_RESPONSE',
      url: 'https://example.test/playlist.m3u8',
      method: 'GET',
      details: { classification: 'HLS_MEDIA', body: '#EXTM3U' }
    }]
  };
  const receiver = browserWindow.STXProbeConnectivityAdapter.createReceiver({
    transport: relay,
    key: KEY,
    workspaceId: WORKSPACE,
    clientId: 'stx-lab-browser-test'
  });
  const connected = await receiver.connect();
  assert.strictEqual(connected.workspaceId, WORKSPACE);
  assert.strictEqual(connected.deviceAuthenticatedAt, null, 'Lab receiver validation must not authenticate the Android sender');
  assert.strictEqual(relay.pairings.get(KEY).authenticatedAt, null, 'Lab polling leaves Android authentication untouched');
  await sender.connect();
  await sender.send(batch);
  const authenticatedStatus = await receiver.connect();
  assert.ok(authenticatedStatus.deviceAuthenticatedAt, 'Lab observes Android authentication after Android calls /status');

  let importAttempts = 0;
  const failedImport = await receiver.receive(async function () {
    importAttempts += 1;
    throw new Error('workspace persistence unavailable');
  });
  assert.strictEqual(importAttempts, 1);
  assert.strictEqual(failedImport.failed.length, 1);
  assert.strictEqual(failedImport.pending, 1);
  let snapshot = await relay.snapshot(WORKSPACE);
  assert.strictEqual(snapshot.filter(item => item.batchId === batch.batchId)[0].acknowledged, false,
    'failed durable import leaves relay payload pending');

  let persisted = false;
  const result = await receiver.receive(async function (received) {
    assert.strictEqual(received.id, batch.batchId);
    persisted = true;
  });
  assert.strictEqual(persisted, true);
  assert.strictEqual(result.acknowledged.length, 1);
  assert.strictEqual(result.acknowledged[0], batch.batchId);
  snapshot = await relay.snapshot(WORKSPACE);
  assert.strictEqual(snapshot.filter(item => item.batchId === batch.batchId)[0].acknowledged, true,
    'ACK occurs only after importer resolves successfully');


  const orderedBatches = [1, 2, 3].map(function (index) {
    return {
      batchId: 'lab-adapter-ordered-' + index,
      events: [{
        eventId: 'lab-adapter-ordered-event-' + index,
        capturedAt: 1798651200000 + index,
        sessionId: 'lab-adapter-session',
        type: 'API_RESPONSE',
        url: 'https://example.test/playlist-' + index + '.m3u8',
        method: 'GET',
        details: { classification: 'HLS_MEDIA', body: '#EXTM3U' }
      }]
    };
  });
  for (let index = 0; index < orderedBatches.length; index += 1) await sender.send(orderedBatches[index]);
  const partial = await receiver.receive(async function (received) {
    if (received.id === orderedBatches[1].batchId) throw new Error('second batch import failed');
  });
  assert.strictEqual(Array.from(partial.acknowledged).join(','), orderedBatches[0].batchId);
  assert.strictEqual(partial.failed[0].batchId, orderedBatches[1].batchId);
  assert.strictEqual(partial.pending, 2);
  const resumed = await receiver.receive(async function () {});
  assert.strictEqual(Array.from(resumed.acknowledged).join(','), [orderedBatches[1].batchId, orderedBatches[2].batchId].join(','));
  assert.strictEqual(resumed.pending, 0);
  const mismatched = browserWindow.STXProbeConnectivityAdapter.createReceiver({
    transport: relay,
    key: KEY,
    workspaceId: 'ws_ffffffffffffffff'
  });
  await assert.rejects(mismatched.connect(), function (error) {
    return error && error.code === 'workspace_mismatch';
  });

  console.log('STX Probe Lab connectivity adapter tests passed (browser export, workspace identity, import-before-ACK, retry).');
}

run().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
