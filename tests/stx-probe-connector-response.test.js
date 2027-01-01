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

  window.STXEvidenceIntelligence = {
    async process() { return { requestCount: 4, profiles: [] }; },
    async latest() { return { requestCount: 2, profiles: [] }; }
  };
  window.stxRenderEvidenceIntelligence = function () { throw new Error('renderer regression'); };
  let analysis = await window.STXProbeConnector.analyzeImportedBatch({}, 'ws_1234567890abcdef',
    { newEvents: 1, playlistId: 'playlist-1' }, { id: 'batch-1' });
  assert.strictEqual(analysis.error, null, 'analysis success remains successful when presentation rendering fails');
  assert.strictEqual(analysis.renderError.message, 'renderer regression', 'rendering failures are reported separately from durable import');
  assert.strictEqual(analysis.analyzedCount, 4);
  window.STXEvidenceIntelligence.process = async function () { throw new Error('analysis regression'); };
  analysis = await window.STXProbeConnector.analyzeImportedBatch({}, 'ws_1234567890abcdef',
    { newEvents: 1, playlistId: 'playlist-1' }, { id: 'batch-2' });
  assert.strictEqual(analysis.error.message, 'analysis regression', 'post-import analysis failures are captured instead of rejecting the import callback');
  assert.strictEqual(analysis.renderError, null);
  assert.ok(source.indexOf('await analyzeImportedBatch(repo,workspaceId,result,batch)') !== -1,
    'polling runs evidence intelligence through the non-blocking post-import boundary');
  const isolatedWindow = {};
  const isolatedDocument = { readyState: 'loading', addEventListener() {} };
  vm.runInNewContext(source, { window: isolatedWindow, document: isolatedDocument }, { filename: connectorPath });
  const isolated = isolatedWindow.STXProbeConnector;
  assert.strictEqual(isolated.sessionSet('probe-key', 'abc123'), false, 'blocked session storage falls back to in-memory session state');
  assert.strictEqual(isolated.sessionGet('probe-key'), 'abc123', 'in-memory session fallback reads the saved value');
  isolated.sessionRemove('probe-key');
  assert.strictEqual(isolated.sessionGet('probe-key'), '', 'in-memory session fallback clears values');
  const fallbackHashA = await isolated.sha256Text('stable fingerprint');
  const fallbackHashB = await isolated.sha256Text('stable fingerprint');
  const fallbackHashC = await isolated.sha256Text('different fingerprint');
  assert.strictEqual(fallbackHashA, fallbackHashB, 'fallback fingerprint is deterministic without Web Crypto');
  assert.notStrictEqual(fallbackHashA, fallbackHashC, 'fallback fingerprint distinguishes different evidence');
  console.log('STX probe connector response tests passed.');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
