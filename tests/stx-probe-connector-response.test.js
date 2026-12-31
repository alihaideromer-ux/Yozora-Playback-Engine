'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const connectorPath = path.join(__dirname, '..', 'preview', 'stx-probe-connector.js');
const source = fs.readFileSync(connectorPath, 'utf8');
const window = {};
const document = { readyState: 'loading', addEventListener() {} };
vm.runInNewContext(source, { window, document }, { filename: connectorPath });
const parseApiResponse = window.STXProbeConnector.parseApiResponse;
const disconnectButtonState = window.STXProbeConnector.disconnectButtonState;
const pairingReadbackMatches = window.STXProbeConnector.pairingReadbackMatches;

function response(body, status, contentType) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get(name) { return name.toLowerCase() === 'content-type' ? contentType : null; } },
    async text() { return body; }
  };
}

async function run() {
  let action = disconnectButtonState(false, false);
  assert.strictEqual(action.hidden, true, 'no action button is shown before pairing starts');
  action = disconnectButtonState(true, false);
  assert.strictEqual(action.hidden, false, 'pending pairing exposes its clear action');
  assert.strictEqual(action.textContent, 'Clear pairing key', 'pending pairing does not claim a device is connected');
  action = disconnectButtonState(true, true);
  assert.strictEqual(action.hidden, false, 'authenticated pairing exposes its local clear action');
  assert.strictEqual(action.textContent, 'Clear pairing key', 'disconnect is shown only after APK authentication');
  action = disconnectButtonState(false, false);
  assert.strictEqual(action.hidden, true, 'clearing pairing hides the action again');
  assert.strictEqual(pairingReadbackMatches({ workspaceId: 'ws_1234567890abcdef', batches: [] }, 'ws_1234567890abcdef'), true, 'pairing read-back confirms the exact workspace and inbox contract');
  assert.strictEqual(pairingReadbackMatches({ workspaceId: 'ws_other', batches: [] }, 'ws_1234567890abcdef'), false, 'pairing read-back rejects a receiver/workspace mismatch');
  assert.strictEqual(pairingReadbackMatches({ workspaceId: 'ws_1234567890abcdef' }, 'ws_1234567890abcdef'), false, 'pairing read-back rejects an incomplete receiver response');
  const success = await parseApiResponse(response('{"ok":true}', 200, 'application/json'), 'pair', 'POST');
  assert.strictEqual(success.ok, true, 'valid JSON success response is returned');

  await assert.rejects(
    parseApiResponse(response('<!DOCTYPE html><html><title>Not Found</title></html>', 404, 'text/html'), 'pair', 'POST'),
    /non-JSON response \(HTTP 404, text\/html\).*POST \/api\/stx-probe\/pair/,
    'HTML response reports status, content type, method, and endpoint'
  );

  await assert.rejects(
    parseApiResponse(response('{"error":"Probe is not paired"}', 401, 'application/json'), 'inbox', 'GET'),
    /Probe is not paired/,
    'JSON API errors retain their server message'
  );

  console.log('STX probe connector response tests passed.');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
