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
const values = new Map();
const kv = {
  async get(key) { return values.has(key) ? values.get(key) : null; },
  async put(key, value) { values.set(key, value); },
  async delete(key) { values.delete(key); },
  async list(options) { return { keys: Array.from(values.keys()).filter(key => key.startsWith(options.prefix)).slice(0, options.limit).map(name => ({ name })) }; }
};
const cryptoShim = { subtle: { digest(algorithm, bytes) {
  return Promise.resolve(nodeCrypto.createHash('sha256').update(Buffer.from(bytes)).digest());
} } };
const workerPath = path.join(__dirname, '..', 'functions', 'api', 'stx-probe', '[[path]].js');
const source = fs.readFileSync(workerPath, 'utf8').replace('export async function onRequest(context)', 'async function onRequest(context)') + '\nmodule.exports = { onRequest };';
const workerModule = { exports: {} };
vm.runInNewContext(source, { module: workerModule, exports: workerModule.exports, URL, Response: TestResponse, TextEncoder: util.TextEncoder, crypto: cryptoShim }, { filename: workerPath });
const onRequest = workerModule.exports.onRequest;
function makeRequest(method, action, body, key) {
  return {
    method, url: 'https://lab.example/api/stx-probe/' + action,
    headers: { get(name) { if (name.toLowerCase() === 'origin') return ''; if (name.toLowerCase() === 'x-stx-probe-key') return key || ''; return null; } },
    async json() { return body; }, async text() { return JSON.stringify(body); }
  };
}
async function run() {
  const key = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGH', workspaceId = 'ws_0123456789abcdef';
  let response = await onRequest({ request: makeRequest('POST', 'pair', { workspaceId, key }), env: { STX_PROBE_KV: kv } });
  assert.strictEqual(response.status, 200, 'Lab can create a pairing key');

  const failingKv = Object.assign({}, kv, { async put() { throw new Error('simulated KV write failure'); } });
  response = await onRequest({ request: makeRequest('POST', 'pair', { workspaceId, key: key + 'X' }), env: { STX_PROBE_KV: failingKv } });
  const failure = await response.json();
  assert.strictEqual(response.status, 500, 'KV write failures are returned as an API response');
  assert.strictEqual(failure.stage, 'kv-put', 'KV write failures identify the failing pairing stage');
  assert.strictEqual(failure.error, 'Pairing record could not be saved to STX_PROBE_KV', 'KV write failures return a safe actionable message');
  response = await onRequest({ request: makeRequest('GET', 'inbox', null, key), env: { STX_PROBE_KV: kv } });
  let payload = await response.json();
  assert.strictEqual(payload.deviceAuthenticatedAt, null, 'a generated key alone is not a connected device');
  response = await onRequest({ request: makeRequest('GET', 'status', null, key), env: { STX_PROBE_KV: kv } });
  payload = await response.json();
  assert.strictEqual(payload.ok, true, 'APK authentication succeeds with the issued key');
  const authenticatedAt = payload.deviceAuthenticatedAt;
  assert.ok(authenticatedAt, 'successful APK authentication is timestamped');
  response = await onRequest({ request: makeRequest('GET', 'inbox', null, key), env: { STX_PROBE_KV: kv } });
  payload = await response.json();
  assert.strictEqual(payload.deviceAuthenticatedAt, authenticatedAt, 'Lab inbox exposes the successful APK authentication');
  console.log('STX probe pairing handshake tests passed.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
