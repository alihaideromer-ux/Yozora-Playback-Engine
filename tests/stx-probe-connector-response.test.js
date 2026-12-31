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

function response(body, status, contentType) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get(name) { return name.toLowerCase() === 'content-type' ? contentType : null; } },
    async text() { return body; }
  };
}

async function run() {
  assert.deepStrictEqual(disconnectButtonState(false, false), { hidden: true, textContent: 'Clear pending key' }, 'no action button is shown before pairing starts');
  assert.deepStrictEqual(disconnectButtonState(true, false), { hidden: false, textContent: 'Clear pending key' }, 'pending pairing offers key clearing, not disconnect');
  assert.deepStrictEqual(disconnectButtonState(true, true), { hidden: false, textContent: 'Disconnect' }, 'disconnect is shown only after APK authentication');
  assert.deepStrictEqual(disconnectButtonState(false, false), { hidden: true, textContent: 'Clear pending key' }, 'clearing pairing hides the action again');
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
