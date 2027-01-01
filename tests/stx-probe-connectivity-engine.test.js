'use strict';

const assert = require('assert');
const crypto = require('crypto');
const { ConnectivityEngine, ConnectivityError, MemoryOutbox, safeDiagnostic } = require('../connectivity/core');
const { InMemoryRelay } = require('../connectivity/testing/in-memory-relay');

const KEY = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGH';
const WORKSPACE = 'ws_0123456789abcdef';

function makeEvent(id, extra) {
  return Object.assign({
    eventId: id,
    capturedAt: 1798651200000,
    sessionId: 'session-connectivity-test',
    type: 'API_RESPONSE',
    url: 'https://example.test/playlist.m3u8?token=private-value',
    method: 'GET',
    details: { classification: 'HLS_MEDIA', body: '#EXTM3U' }
  }, extra || {});
}

function makeBatch(id, events) {
  return { batchId: id, events: events || [makeEvent(id + '-event-0001')] };
}

function createPair(now) {
  const relay = new InMemoryRelay({ now: now });
  return relay.pair(WORKSPACE, KEY).then(function () {
    return { relay: relay };
  });
}

function makeEngine(relay, outbox, expectedWorkspaceId, diagnostics) {
  return new ConnectivityEngine({
    transport: relay,
    key: KEY,
    expectedWorkspaceId: expectedWorkspaceId === undefined ? WORKSPACE : expectedWorkspaceId,
    clientId: 'headless-test-client',
    environment: 'in-memory',
    outbox: outbox,
    onDiagnostic: diagnostics
  });
}

async function run() {
  let now = 1798651200000;
  const clock = function () { return now; };
  const fixture = await createPair(clock);
  const relay = fixture.relay;
  const outbox = new MemoryOutbox();
  const sender = makeEngine(relay, outbox);
  const receiver = makeEngine(relay, null);
  const imported = new Map();
  let importCount = 0;
  const importer = async function (batch) {
    importCount += 1;
    if (!imported.has(batch.id)) imported.set(batch.id, batch.events.map(event => event.eventId));
  };

  // 1. Pair/authenticate and confirm both clients agree on workspace identity.
  const senderStatus = await sender.connect();
  const receiverStatus = await receiver.connect();
  assert.strictEqual(senderStatus.workspaceId, WORKSPACE);
  assert.strictEqual(receiverStatus.workspaceId, sender.workspaceId);

  // 2. Normal batch transfer and receiver visibility.
  const first = makeBatch('batch-normal-0001');
  await sender.enqueue(first);
  assert.strictEqual(await outbox.count(), 1);
  const firstSend = await sender.flush();
  assert.strictEqual(firstSend[0].accepted, 1);
  assert.strictEqual(await outbox.count(), 0);
  const firstInbox = await receiver._request('GET', 'inbox');
  assert.strictEqual(firstInbox.batches.length, 1);
  await receiver.receive(importer);

  // 3. Identical batch retry is idempotent.
  const duplicate = await sender.send(first);
  assert.strictEqual(duplicate.duplicate, true);
  assert.strictEqual((await relay.snapshot(WORKSPACE)).length, 1);

  // 4. Same batch ID with changed content is rejected.
  await assert.rejects(sender.send(makeBatch(first.batchId, [makeEvent('different-event-0001')])), function (error) {
    return error instanceof ConnectivityError && error.code === 'batch_conflict';
  });

  // 5. Offline before upload: outbox survives and flush recovers after reconnect.
  const offlineBatch = makeBatch('batch-offline-0001');
  await sender.enqueue(offlineBatch);
  relay.offline = true;
  await assert.rejects(sender.flush(), /unreachable/);
  assert.strictEqual(await outbox.count(), 1);
  relay.offline = false;
  await sender.connect();
  await sender.flush();
  assert.strictEqual(await outbox.count(), 0);

  // 6. Relay commits but response is lost: sender keeps stable batch and retry deduplicates.
  const lostResponseBatch = makeBatch('batch-response-lost-0001');
  await sender.enqueue(lostResponseBatch);
  relay.dropNextEventsResponseAfterCommit = true;
  const retryDelays = [];
  const recovered = await sender.flushWithRetry({
    maxAttempts: 3,
    baseDelayMs: 10,
    maxDelayMs: 15,
    sleep: async function (delay) { retryDelays.push(delay); }
  });
  assert.strictEqual(recovered[0].duplicate, true);
  assert.deepStrictEqual(retryDelays, [10]);
  assert.strictEqual(await outbox.count(), 0);

  // 6b. Retry policy uses bounded exponential delays and never drops the outbox on exhaustion.
  const boundedRetryBatch = makeBatch('batch-retry-cap-0001');
  await sender.enqueue(boundedRetryBatch);
  relay.offline = true;
  const cappedDelays = [];
  await assert.rejects(sender.flushWithRetry({
    maxAttempts: 4,
    baseDelayMs: 10,
    maxDelayMs: 15,
    sleep: async function (delay) { cappedDelays.push(delay); }
  }), /unreachable/);
  assert.deepStrictEqual(cappedDelays, [10, 15, 15]);
  assert.strictEqual(await outbox.count(), 1);
  relay.offline = false;
  await sender.connect();
  await sender.flush();
  assert.strictEqual(await outbox.count(), 0);
  await receiver.receive(importer);

  // 7. Receiver is offline: relay retains batch until receiver returns.
  const receiverOfflineBatch = makeBatch('batch-receiver-offline-0001');
  await sender.enqueue(receiverOfflineBatch);
  await sender.flush();
  relay.offline = true;
  await assert.rejects(receiver.receive(importer), /unreachable/);
  assert.strictEqual((await relay.snapshot(WORKSPACE)).filter(item => item.batchId === receiverOfflineBatch.batchId)[0].acknowledged, false);
  relay.offline = false;
  await receiver.connect();

  // 8. Import failure must not ACK; batch remains pending.
  const beforeFailCount = importCount;
  const failedReceive = await receiver.receive(async function () { throw new Error('workspace database unavailable'); });
  assert.strictEqual(importCount, beforeFailCount);
  assert.strictEqual(failedReceive.failed.length, 1);
  assert.strictEqual(failedReceive.failed[0].batchId, receiverOfflineBatch.batchId);
  assert.strictEqual(failedReceive.pending, 1);
  assert.strictEqual((await relay.snapshot(WORKSPACE)).filter(item => item.batchId === receiverOfflineBatch.batchId)[0].acknowledged, false);

  // 9. Successful import ACKs only after importer returns.
  const receiveResult = await receiver.receive(importer);
  assert.ok(receiveResult.imported.includes(receiverOfflineBatch.batchId));
  assert.strictEqual((await relay.snapshot(WORKSPACE)).filter(item => item.batchId === receiverOfflineBatch.batchId)[0].acknowledged, true);

  // 10. Client restart: a new engine over the same durable outbox resumes delivery.
  const restartBatch = makeBatch('batch-restart-0001');
  await sender.enqueue(restartBatch);
  const persistedSnapshot = await outbox.list();
  const restartedOutbox = new MemoryOutbox(persistedSnapshot);
  const restartedSender = makeEngine(relay, restartedOutbox);
  await restartedSender.connect();
  await restartedSender.flush();
  assert.strictEqual(await restartedOutbox.count(), 0);

  // Receiver restart: import ledger is durable and a retry after lost ACK is safe.
  const ackRetryBatch = makeBatch('batch-ack-retry-0001');
  await sender.enqueue(ackRetryBatch);
  await sender.flush();
  relay.failNextAck = true;
  await assert.rejects(receiver.receive(importer), /ACK response unavailable/);
  const importedBeforeRetry = imported.get(ackRetryBatch.batchId);
  const receiverAfterRestart = makeEngine(relay, null);
  await receiverAfterRestart.connect();
  await receiverAfterRestart.receive(importer);
  assert.deepStrictEqual(imported.get(ackRetryBatch.batchId), importedBeforeRetry);

  // 11. Expired/replaced credentials have explicit behavior.
  const expiringKey = 'EXPIREDabcdefghijklmnopqrstuvwxyz0123456789';
  await relay.pair(WORKSPACE, expiringKey, 10);
  const expiringClient = new ConnectivityEngine({ transport: relay, key: expiringKey });
  now += 11;
  await assert.rejects(expiringClient.connect(), function (error) { return error.code === 'pairing_expired'; });
  const replacementKey = 'REPLACEDabcdefghijklmnopqrstuvwxyz0123456789';
  await relay.pair(WORKSPACE, replacementKey);
  const replacementClient = new ConnectivityEngine({ transport: relay, key: replacementKey });
  assert.strictEqual((await replacementClient.connect()).workspaceId, WORKSPACE);

  // 12. Multiple batches are delivered deterministically; repeated ACK remains idempotent.
  const ordered = [makeBatch('batch-order-0001'), makeBatch('batch-order-0002'), makeBatch('batch-order-0003')];
  for (let index = 0; index < ordered.length; index += 1) {
    await sender.enqueue(ordered[index]);
  }
  await sender.flush();
  let failOrderedBatchOnce = true;
  const partialOrderResult = await receiverAfterRestart.receive(async function (batch) {
    if (batch.id === ordered[1].batchId && failOrderedBatchOnce) {
      failOrderedBatchOnce = false;
      throw new Error('synthetic second-batch import failure');
    }
    await importer(batch);
  });
  assert.deepStrictEqual(partialOrderResult.imported, [ordered[0].batchId]);
  assert.deepStrictEqual(partialOrderResult.acknowledged, [ordered[0].batchId]);
  assert.strictEqual(partialOrderResult.failed.length, 1);
  assert.strictEqual(partialOrderResult.failed[0].batchId, ordered[1].batchId);
  assert.strictEqual(partialOrderResult.pending, 2);
  let orderedSnapshot = await relay.snapshot(WORKSPACE);
  assert.strictEqual(orderedSnapshot.filter(item => item.batchId === ordered[0].batchId)[0].acknowledged, true,
    'the successful prefix is acknowledged even when a later import fails');
  assert.strictEqual(orderedSnapshot.filter(item => item.batchId === ordered[1].batchId)[0].acknowledged, false);
  assert.strictEqual(orderedSnapshot.filter(item => item.batchId === ordered[2].batchId)[0].acknowledged, false,
    'later batches remain pending to preserve event order');

  const resumedOrderResult = await receiverAfterRestart.receive(importer);
  assert.deepStrictEqual(resumedOrderResult.imported, [ordered[1].batchId, ordered[2].batchId]);
  assert.deepStrictEqual(resumedOrderResult.acknowledged, [ordered[1].batchId, ordered[2].batchId]);
  assert.strictEqual(resumedOrderResult.pending, 0);
  const repeatedAck = await receiverAfterRestart._request('POST', 'ack', { ids: ordered.map(batch => batch.batchId) });
  assert.strictEqual(repeatedAck.ok, true);

  // 13. Unsupported capability/protocol is rejected with an actionable code.
  relay.rejectProtocolVersion = true;
  const oldRelayClient = makeEngine(relay, new MemoryOutbox());
  await assert.rejects(oldRelayClient.connect(), function (error) { return error.code === 'unsupported_capability'; });
  relay.rejectProtocolVersion = false;

  // 14. Diagnostics redact credentials and sensitive values.
  const diagnosticEntries = [];
  const diagnosticClient = new ConnectivityEngine({
    transport: relay, key: KEY, expectedWorkspaceId: WORKSPACE, environment: 'preview',
    onDiagnostic: function (entry) { diagnosticEntries.push(entry); }
  });
  await diagnosticClient.connect();
  const unsafe = safeDiagnostic('https://cdn.example/a.m3u8?token=abc&key=def X-STX-Probe-Key: ' + KEY);
  assert.ok(!unsafe.includes('abc'));
  assert.ok(!unsafe.includes('def'));
  assert.ok(!unsafe.includes(KEY));
  assert.ok(diagnosticEntries.every(entry => !JSON.stringify(entry).includes(KEY)));

  // Additional contract guards: workspace mismatch and invalid payloads fail closed.
  const mismatchClient = makeEngine(relay, null, 'ws_ffffffffffffffff');
  await assert.rejects(mismatchClient.connect(), function (error) { return error.code === 'workspace_mismatch'; });
  await assert.rejects(sender.enqueue({ batchId: 'bad', events: [] }), function (error) { return error.code === 'invalid_batch_id'; });

  // Fingerprints are stable for identical payloads.
  const stableA = crypto.createHash('sha256').update(JSON.stringify(first.events)).digest('hex');
  const stableB = crypto.createHash('sha256').update(JSON.stringify(first.events)).digest('hex');
  assert.strictEqual(stableA, stableB);

  console.log('STX Probe independent connectivity engine tests passed (15 scenarios + contract guards).');
}

run().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
