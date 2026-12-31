'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');
const util = require('util');

class TestResponse {
  constructor(body, init) { this.body = body; this.status = init && init.status || 200; this.headers = init && init.headers || {}; }
  async json() { return JSON.parse(this.body); }
}

class MemoryD1Statement {
  constructor(db, sql) { this.db = db; this.sql = sql.replace(/\s+/g, ' ').trim().toUpperCase(); this.args = []; }
  bind(...args) { this.args = args; return this; }
  async first() {
    if (this.sql.includes('FROM STX_PROBE_PAIRINGS')) return this.db.pairings.get(this.args[0]) || null;
    if (this.sql.includes('FROM STX_PROBE_BATCHES')) return this.db.batches.get(this.args[0] + ':' + this.args[1]) || null;
    throw new Error('Unexpected D1 first query: ' + this.sql);
  }
  async all() {
    if (!this.sql.includes('FROM STX_PROBE_BATCHES')) throw new Error('Unexpected D1 all query: ' + this.sql);
    const now = this.args[1];
    const results = Array.from(this.db.batches.values()).filter(row =>
      row.workspace_id === this.args[0] && row.acknowledged_at == null &&
      row.events_json != null && row.expires_at > now
    ).sort((a, b) => a.received_at.localeCompare(b.received_at)).slice(0, 1000)
      .map(row => ({ id: row.batch_id, receivedAt: row.received_at, events_json: row.events_json }));
    return { results };
  }
  async run() {
    const a = this.args;
    if (this.sql.startsWith('DELETE FROM STX_PROBE_PAIRINGS')) {
      let changes = 0;
      for (const [key, row] of this.db.pairings) if (row.expires_at <= a[0]) { this.db.pairings.delete(key); changes++; }
      return { meta: { changes } };
    }
    if (this.sql.startsWith('DELETE FROM STX_PROBE_BATCHES')) {
      let changes = 0;
      for (const [key, row] of this.db.batches) if (row.acknowledged_at == null && row.expires_at != null && row.expires_at <= a[0]) { this.db.batches.delete(key); changes++; }
      return { meta: { changes } };
    }
    if (this.sql.startsWith('INSERT INTO STX_PROBE_PAIRINGS')) {
      this.db.pairings.set(a[0], { key_hash: a[0], workspace_id: a[1], created_at: a[2], device_authenticated_at: null, expires_at: a[3] });
      return { meta: { changes: 1 } };
    }
    if (this.sql.startsWith('UPDATE STX_PROBE_PAIRINGS')) {
      if (this.sql.includes('DEVICE_AUTHENTICATED_AT')) {
        const row = this.db.pairings.get(a[2]);
        if (row) { row.device_authenticated_at = a[0]; row.expires_at = a[1]; }
        return { meta: { changes: row ? 1 : 0 } };
      }
      const row = this.db.pairings.get(a[1]);
      if (row) row.expires_at = a[0];
      return { meta: { changes: row ? 1 : 0 } };
    }
    if (this.sql.startsWith('INSERT INTO STX_PROBE_BATCHES')) {
      const key = a[0] + ':' + a[1];
      if (this.db.batches.has(key)) return { meta: { changes: 0 } };
      this.db.batches.set(key, { workspace_id: a[0], batch_id: a[1], fingerprint: a[2], accepted: a[3], received_at: a[4], events_json: a[5], acknowledged_at: null, expires_at: a[6] });
      return { meta: { changes: 1 } };
    }
    if (this.sql.startsWith('UPDATE STX_PROBE_BATCHES')) {
      const row = this.db.batches.get(a[1] + ':' + a[2]);
      if (row && row.acknowledged_at == null) { row.acknowledged_at = a[0]; row.events_json = null; row.expires_at = null; return { meta: { changes: 1 } }; }
      return { meta: { changes: 0 } };
    }
    throw new Error('Unexpected D1 run query: ' + this.sql);
  }
}

class MemoryD1 {
  constructor() { this.pairings = new Map(); this.batches = new Map(); }
  prepare(sql) { return new MemoryD1Statement(this, sql); }
  async batch(statements) { const results = []; for (const statement of statements) results.push(await statement.run()); return results; }
}

const db = new MemoryD1();
let kvTouched = false;
const forbiddenKv = {
  async get() { kvTouched = true; throw new Error('KV must not be used'); },
  async put() { kvTouched = true; throw new Error('KV must not be used'); },
  async delete() { kvTouched = true; throw new Error('KV must not be used'); },
  async list() { kvTouched = true; throw new Error('KV must not be used'); }
};
const cryptoShim = { subtle: { digest(algorithm, bytes) {
  return Promise.resolve(nodeCrypto.createHash('sha256').update(Buffer.from(bytes)).digest());
} }, randomUUID: () => nodeCrypto.randomUUID() };
const workerPath = path.join(__dirname, '..', 'functions', 'api', 'stx-probe', '[[path]].js');
const source = fs.readFileSync(workerPath, 'utf8').replace('export async function onRequest(context)', 'async function onRequest(context)') + '\nmodule.exports = { onRequest };';
const workerModule = { exports: {} };
vm.runInNewContext(source, { module: workerModule, exports: workerModule.exports, URL, Response: TestResponse, TextEncoder: util.TextEncoder, crypto: cryptoShim, Date, JSON, Set, Map, Array, Number, String, Object, RegExp }, { filename: workerPath });
const onRequest = workerModule.exports.onRequest;

function makeRequest(method, action, body, key) {
  return {
    method, url: 'https://lab.example/api/stx-probe/' + action,
    headers: { get(name) { if (name.toLowerCase() === 'origin') return ''; if (name.toLowerCase() === 'x-stx-probe-key') return key || ''; return null; } },
    async json() { return body; },
    async text() { return JSON.stringify(body); }
  };
}
async function payload(response) { return response.json(); }

async function run() {
  const key = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGH';
  const workspaceId = 'ws_0123456789abcdef';
  let response = await onRequest({ request: makeRequest('POST', 'pair', { workspaceId, key }), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  assert.strictEqual(response.status, 200, 'Lab can create a pairing key in D1');
  const issued = await payload(response);
  assert.strictEqual(issued.workspaceId, workspaceId, 'pair response identifies the registered workspace');
  assert.strictEqual(issued.expiresInSeconds, 86400, 'new pairing keys receive a 24-hour pending lifetime');
  const initialExpiry = db.pairings.values().next().value.expires_at;

  response = await onRequest({ request: makeRequest('GET', 'inbox', null, key), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  let inbox = await payload(response);
  assert.strictEqual(inbox.deviceAuthenticatedAt, null, 'a generated key alone is not a connected device');
  assert.strictEqual(db.pairings.values().next().value.expires_at, initialExpiry, 'Lab polling does not extend an unauthenticated pending key');

  response = await onRequest({ request: makeRequest('GET', 'status', null, key), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  const status = await payload(response);
  assert.strictEqual(response.status, 200, 'APK authentication succeeds with the issued key');
  assert.ok(status.deviceAuthenticatedAt, 'successful APK authentication is timestamped');
  const authenticatedExpiry = db.pairings.values().next().value.expires_at;
  db.pairings.values().next().value.expires_at = Date.now() + 1000;

  const event = { eventId: 'evt-1', capturedAt: 1798651200000, sessionId: 'session-1', time: '12:00:00', type: 'API_RESPONSE', url: 'https://anixo.buzz/api/stream.m3u8?token=should-not-leak', method: 'GET', details: { classification: 'HLS_MEDIA', body: '#EXTM3U\\nhttps://cdn.example/segment.ts?token=should-not-leak', authorization: 'secret' } };
  const batch = { batchId: 'probe-batch-0001', events: [event] };
  response = await onRequest({ request: makeRequest('POST', 'events', batch, key), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  let sent = await payload(response);
  assert.strictEqual(response.status, 202, 'new batch is accepted');
  assert.strictEqual(sent.duplicate, false, 'first send is not a duplicate');

  response = await onRequest({ request: makeRequest('POST', 'events', batch, key), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  sent = await payload(response);
  assert.strictEqual(sent.duplicate, true, 'retry is idempotent');

  const conflicting = { batchId: batch.batchId, events: [{ ...event, details: { classification: 'HLS_MEDIA', status: 409 } }] };
  response = await onRequest({ request: makeRequest('POST', 'events', conflicting, key), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  assert.strictEqual(response.status, 409, 'reusing a batch ID with different content is rejected');

  response = await onRequest({ request: makeRequest('GET', 'inbox', null, key), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  inbox = await payload(response);
  assert.strictEqual(inbox.batches.length, 1, 'Lab can retrieve a pending batch');
  assert.ok(db.pairings.values().next().value.expires_at > authenticatedExpiry, 'authenticated inbox polling renews the active pairing');
  assert.strictEqual(inbox.batches[0].events[0].details.authorization, undefined, 'sensitive event fields are removed');
  assert.ok(inbox.batches[0].events[0].url.includes('[REDACTED]'), 'URL secrets are redacted');
  assert.ok(!inbox.batches[0].events[0].details.body.includes('should-not-leak'), 'response body secrets are redacted');

  response = await onRequest({ request: makeRequest('POST', 'ack', { ids: [batch.batchId] }, key), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  assert.strictEqual(response.status, 200, 'Lab can acknowledge a batch');
  const stored = db.batches.get(workspaceId + ':' + batch.batchId);
  assert.strictEqual(stored.events_json, null, 'ACK removes the only stored payload copy');
  assert.strictEqual(stored.fingerprint.length, 64, 'ACK retains a compact deduplication fingerprint');

  response = await onRequest({ request: makeRequest('GET', 'inbox', null, key), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  inbox = await payload(response);
  assert.strictEqual(inbox.batches.length, 0, 'acknowledged batch is no longer delivered');

  response = await onRequest({ request: makeRequest('POST', 'events', batch, key), env: { STX_PROBE_DB: db, STX_PROBE_KV: forbiddenKv } });
  sent = await payload(response);
  assert.strictEqual(sent.duplicate, true, 'retry after ACK remains deduplicated');
  assert.strictEqual(db.batches.size, 1, 'retry after ACK does not recreate a payload');

  const unknownKey = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGH';
  response = await onRequest({ request: makeRequest('GET', 'inbox', null, unknownKey), env: { STX_PROBE_DB: db } });
  const unknown = await payload(response);
  assert.strictEqual(response.status, 401, 'unknown pairing key is rejected');
  assert.strictEqual(unknown.code, 'pairing_not_found', 'unknown key has a distinct diagnostic code');
  const expiredKey = 'EXPIREDabcdefghijklmnopqrstuvwxyz0123456789';
  const expiredHash = nodeCrypto.createHash('sha256').update(expiredKey).digest('hex');
  db.pairings.set(expiredHash, { key_hash: expiredHash, workspace_id: workspaceId, created_at: new Date().toISOString(), device_authenticated_at: null, expires_at: Date.now() - 1 });
  response = await onRequest({ request: makeRequest('GET', 'inbox', null, expiredKey), env: { STX_PROBE_DB: db } });
  const expired = await payload(response);
  assert.strictEqual(response.status, 401, 'expired pairing key is rejected');
  assert.strictEqual(expired.code, 'pairing_expired', 'expired key has a distinct diagnostic code');
  assert.ok(db.pairings.has(expiredHash), 'expired pairing tombstone remains available for accurate diagnostics');

  const missingDb = await onRequest({ request: makeRequest('POST', 'pair', { workspaceId, key }), env: {} });
  assert.strictEqual(missingDb.status, 503, 'missing D1 binding fails safely');
  assert.strictEqual(kvTouched, false, 'receiver never calls the legacy KV binding');

  console.log('STX probe D1 receiver tests passed.');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
