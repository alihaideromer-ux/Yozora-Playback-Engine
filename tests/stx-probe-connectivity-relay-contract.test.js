'use strict';

const crypto = require('crypto');
const assert = require('assert');
const { ConnectivityEngine, MemoryOutbox } = require('../connectivity/core');

const baseUrl = String(process.env.STX_PROBE_RELAY_URL || '').replace(/\/$/, '');
if (!baseUrl) {
  throw new Error('Set STX_PROBE_RELAY_URL to the deployed preview relay origin.');
}

class FetchTransport {
  async request(request) {
    const response = await fetch(baseUrl + request.path, {
      method: request.method,
      headers: Object.assign({ Accept: 'application/json' }, request.headers || {},
        request.body == null ? {} : { 'Content-Type': 'application/json' }),
      body: request.body == null ? undefined : JSON.stringify(request.body)
    });
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch (_) {
      throw Object.assign(new Error('Relay returned non-JSON response.'), { code: 'invalid_json', status: response.status });
    }
    if (!response.ok) {
      throw Object.assign(new Error(data.error || ('HTTP ' + response.status)), {
        code: data.code || 'http_error',
        status: response.status
      });
    }
    return data;
  }
}

async function run() {
  const transport = new FetchTransport();
  const key = crypto.randomBytes(32).toString('hex');
  const workspaceId = 'ws_' + crypto.randomBytes(12).toString('hex');
  const pairResponse = await fetch(baseUrl + '/api/stx-probe/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ workspaceId: workspaceId, key: key })
  });
  const pair = await pairResponse.json();
  assert.strictEqual(pairResponse.status, 200, 'preview relay accepts a new pairing');
  assert.strictEqual(pair.workspaceId, workspaceId, 'pairing binds the expected workspace');

  const outbox = new MemoryOutbox();
  const sender = new ConnectivityEngine({
    transport: transport,
    key: key,
    expectedWorkspaceId: workspaceId,
    clientId: 'c1-live-contract-sender',
    environment: baseUrl,
    outbox: outbox
  });
  const receiver = new ConnectivityEngine({
    transport: transport,
    key: key,
    expectedWorkspaceId: workspaceId,
    clientId: 'c1-live-contract-receiver',
    environment: baseUrl
  });

  const receiverStatus = await receiver.connect('receiver-status');
  assert.strictEqual(receiverStatus.workspaceId, workspaceId, 'Lab receiver validation identifies the workspace');
  assert.strictEqual(receiverStatus.deviceAuthenticatedAt, null, 'Lab validation does not authenticate Android');
  await sender.connect();
  const authenticatedReceiverStatus = await receiver.connect('receiver-status');
  assert.ok(authenticatedReceiverStatus.deviceAuthenticatedAt, 'Android /status authentication is visible to the Lab');

  const batch = {
    batchId: 'c1-live-' + crypto.randomBytes(12).toString('hex'),
    events: [{
      eventId: 'c1-event-' + crypto.randomBytes(8).toString('hex'),
      capturedAt: Date.now(),
      sessionId: 'c1-live-contract',
      time: new Date().toISOString(),
      type: 'API_RESPONSE',
      url: 'https://cdn.example/manifest.m3u8?token=live-secret-must-redact',
      method: 'GET',
      track: 'UNKNOWN',
      trackSource: 'contract-test',
      trackConfidence: 'NONE',
      details: {
        classification: 'HLS_MEDIA',
        body: '#EXTM3U\\nhttps://cdn.example/segment.ts?token=live-secret-must-redact'
      }
    }]
  };

  await sender.enqueue(batch);
  const accepted = await sender.flush();
  assert.strictEqual(accepted.length, 1, 'sender flushes one batch');
  assert.strictEqual(accepted[0].accepted, 1, 'relay confirms full batch acceptance');
  assert.strictEqual(await outbox.count(), 0, 'sender clears local batch only after acceptance');

  let imported = null;
  const receiveResult = await receiver.receive(async function (incoming) {
    assert.strictEqual(incoming.workspaceId, workspaceId, 'receiver sees the paired workspace');
    imported = incoming;
  });
  assert.deepStrictEqual(receiveResult.imported, [batch.batchId], 'receiver imports the submitted batch');
  assert.strictEqual(imported.events[0].eventId, batch.events[0].eventId, 'event identity is preserved');
  assert.ok(!imported.events[0].url.includes('live-secret-must-redact'), 'URL secret is redacted by the relay');
  assert.ok(!imported.events[0].details.body.includes('live-secret-must-redact'), 'captured body secret is redacted by the relay');

  const retry = await sender.send(batch);
  assert.strictEqual(retry.duplicate, true, 'retry after Lab ACK remains deduplicated');

  await assert.rejects(sender.send({
    batchId: batch.batchId,
    events: [{ eventId: 'changed-event-id', capturedAt: Date.now(), sessionId: 'conflict', type: 'CONFLICT', details: {} }]
  }), function (error) { return error.code === 'http_error' && error.details.status === 409; });

  console.log('STX Probe connectivity engine preview contract passed: pairing, sender acceptance, Lab import, ACK, redaction, and post-ACK deduplication.');
}

run().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
