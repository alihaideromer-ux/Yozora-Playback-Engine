'use strict';

const API_ROOT = '/api/stx-probe';
const SAFE_ID = /^[A-Za-z0-9_-]{8,80}$/;
const SAFE_KEY = /^[A-Za-z0-9_-]{32,96}$/;

class ConnectivityError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'ConnectivityError';
    this.code = code;
    this.details = details || {};
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function safeDiagnostic(value) {
  return String(value == null ? '' : value)
    .replace(/([?&](?:t|token|access[_-]?token|refresh[_-]?token|api[_-]?key|key|auth|sig|signature|session|device|secret|password|jwt)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/("(?:token|api[_-]?key|authorization|cookie|set-cookie|secret|password|jwt)"\s*:\s*")[^"]*"/gi, '$1[REDACTED]"')
    .replace(/(X-STX-Probe-Key\s*[:=]\s*)[^\s,;]+/gi, '$1[REDACTED]');
}

function validateBatch(batch) {
  if (!batch || typeof batch !== 'object' || Array.isArray(batch)) {
    throw new ConnectivityError('invalid_batch', 'Batch must be an object.');
  }
  if (typeof batch.batchId !== 'string' || !SAFE_ID.test(batch.batchId)) {
    throw new ConnectivityError('invalid_batch_id', 'Batch ID must be 8–80 URL-safe characters.');
  }
  if (!Array.isArray(batch.events) || batch.events.length < 1 || batch.events.length > 40) {
    throw new ConnectivityError('invalid_events', 'Batch must contain between 1 and 40 events.');
  }
  batch.events.forEach(function (event, index) {
    if (!event || typeof event !== 'object' || Array.isArray(event) ||
        typeof event.eventId !== 'string' || !event.eventId ||
        typeof event.type !== 'string' || !event.type) {
      throw new ConnectivityError('invalid_event', 'Invalid event at index ' + index + '.');
    }
  });
}

class ConnectivityEngine {
  constructor(options) {
    options = options || {};
    if (!options.transport || typeof options.transport.request !== 'function') {
      throw new ConnectivityError('missing_transport', 'A transport adapter is required.');
    }
    if (!SAFE_KEY.test(String(options.key || ''))) {
      throw new ConnectivityError('invalid_key', 'A valid pairing key is required.');
    }
    this.transport = options.transport;
    this.key = options.key;
    this.expectedWorkspaceId = options.expectedWorkspaceId || '';
    this.clientId = options.clientId || 'client-unknown';
    this.environment = options.environment || 'unspecified';
    this.apiRoot = (options.apiRoot || API_ROOT).replace(/\/$/, '');
    this.outbox = options.outbox || null;
    this.diagnostics = typeof options.onDiagnostic === 'function' ? options.onDiagnostic : function () {};
    this.workspaceId = '';
    this.connected = false;
    this.capabilities = null;
  }

  _record(stage, state, details) {
    const entry = {
      stage: stage,
      state: state,
      clientId: this.clientId,
      environment: this.environment,
      workspaceId: this.workspaceId || this.expectedWorkspaceId || '',
      details: safeDiagnostic(JSON.stringify(details || {}))
    };
    this.diagnostics(entry);
  }

  async _request(method, action, body) {
    try {
      return await this.transport.request({
        method: method,
        path: this.apiRoot + '/' + action,
        headers: { 'X-STX-Probe-Key': this.key, Accept: 'application/json' },
        body: body == null ? null : clone(body)
      });
    } catch (error) {
      const status = error && error.status ? Number(error.status) : 0;
      const code = error && error.code ? String(error.code) : 'transport_unavailable';
      this._record(action, 'failed', { code: code, status: status, message: safeDiagnostic(error && error.message) });
      throw new ConnectivityError(code, safeDiagnostic(error && error.message || 'Transport request failed.'), {
        stage: action,
        status: status
      });
    }
  }

  async connect(action) {
    const connectAction = action || 'status';
    if (!/^[a-z-]+$/.test(connectAction)) throw new ConnectivityError('invalid_connect_action', 'Connect action is invalid.');
    const result = await this._request('GET', connectAction);
    if (!result || result.ok !== true || typeof result.workspaceId !== 'string') {
      throw new ConnectivityError('invalid_status_response', 'Receiver returned an invalid status response.');
    }
    if (this.expectedWorkspaceId && result.workspaceId !== this.expectedWorkspaceId) {
      throw new ConnectivityError('workspace_mismatch', 'Authenticated receiver workspace does not match the selected workspace.', {
        expectedWorkspaceId: this.expectedWorkspaceId,
        actualWorkspaceId: result.workspaceId
      });
    }
    if (Number(result.idempotencyVersion) < 1) {
      throw new ConnectivityError('unsupported_capability', 'Receiver does not support idempotent batch delivery.');
    }
    this.workspaceId = result.workspaceId;
    this.connected = true;
    this.capabilities = { idempotencyVersion: Number(result.idempotencyVersion) };
    this._record(connectAction, 'connected', { endpoint: this.environment, idempotencyVersion: this.capabilities.idempotencyVersion });
    return clone(result);
  }

  async enqueue(batch) {
    if (!this.outbox || typeof this.outbox.put !== 'function') {
      throw new ConnectivityError('missing_outbox', 'A durable outbox adapter is required before enqueueing.');
    }
    validateBatch(batch);
    await this.outbox.put(clone(batch));
    this._record('outbox', 'persisted', { batchId: batch.batchId, eventCount: batch.events.length });
    return batch.batchId;
  }

  async send(batch) {
    if (!this.connected) throw new ConnectivityError('not_connected', 'Connect to the receiver before sending.');
    validateBatch(batch);
    const result = await this._request('POST', 'events', batch);
    if (!result || result.ok !== true || result.batchId !== batch.batchId ||
        Number(result.accepted) !== batch.events.length) {
      throw new ConnectivityError('partial_or_invalid_acceptance', 'Receiver did not confirm acceptance of the complete batch.', {
        batchId: batch.batchId,
        expected: batch.events.length,
        accepted: result && result.accepted
      });
    }
    this._record('events', result.duplicate ? 'duplicate-accepted' : 'accepted', {
      batchId: batch.batchId,
      accepted: result.accepted
    });
    return clone(result);
  }

  async flush() {
    if (!this.outbox || typeof this.outbox.list !== 'function' || typeof this.outbox.remove !== 'function') {
      throw new ConnectivityError('missing_outbox', 'A durable outbox adapter is required to flush pending batches.');
    }
    if (!this.connected) throw new ConnectivityError('not_connected', 'Connect to the receiver before flushing.');
    const pending = await this.outbox.list();
    const results = [];
    for (let index = 0; index < pending.length; index += 1) {
      const batch = pending[index];
      const result = await this.send(batch);
      await this.outbox.remove(batch.batchId);
      results.push(result);
      this._record('outbox', 'cleared-after-acceptance', { batchId: batch.batchId });
    }
    return results;
  }

  async flushWithRetry(options) {
    options = options || {};
    const maxAttempts = Math.max(1, Number(options.maxAttempts) || 4);
    const baseDelayMs = Math.max(0, Number(options.baseDelayMs) || 500);
    const maxDelayMs = Math.max(baseDelayMs, Number(options.maxDelayMs) || 15000);
    const sleep = typeof options.sleep === 'function' ? options.sleep : function (delay) {
      return new Promise(resolve => setTimeout(resolve, delay));
    };
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await this.flush();
      } catch (error) {
        lastError = error;
        const status = error && error.details ? Number(error.details.status) : 0;
        const retryable = error && (
          error.code === 'transport_unavailable' ||
          error.code === 'network_offline' ||
          error.code === 'response_lost_after_commit' ||
          error.code === 'ack_network_failure' ||
          (error.code === 'http_error' && (status === 429 || status >= 500))
        );
        if (!retryable || attempt === maxAttempts) throw error;
        const delay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
        this._record('retry', 'scheduled', { attempt: attempt, nextAttempt: attempt + 1, delayMs: delay, code: error.code });
        await sleep(delay);
      }
    }
    throw lastError;
  }

  async receive(importBatch) {
    if (!this.connected) throw new ConnectivityError('not_connected', 'Connect to the receiver before receiving.');
    if (typeof importBatch !== 'function') throw new ConnectivityError('missing_importer', 'An idempotent durable importer callback is required.');
    const inbox = await this._request('GET', 'inbox');
    if (!inbox || inbox.ok !== true || inbox.workspaceId !== this.workspaceId || !Array.isArray(inbox.batches)) {
      throw new ConnectivityError('invalid_inbox_response', 'Receiver inbox does not match the authenticated workspace.');
    }
    const acknowledged = [];
    const imported = [];
    const failed = [];
    for (let index = 0; index < inbox.batches.length; index += 1) {
      const batch = inbox.batches[index];
      if (!batch || batch.workspaceId !== this.workspaceId || typeof batch.id !== 'string' || !Array.isArray(batch.events)) {
        const error = new ConnectivityError('invalid_inbox_batch', 'Inbox contains a malformed or cross-workspace batch.');
        failed.push({ batchId: batch && batch.id ? String(batch.id) : '', code: error.code, message: error.message });
        this._record('inbox-import', 'failed', { batchId: batch && batch.id || '', code: error.code, message: error.message });
        break;
      }
      try {
        await importBatch(clone(batch));
        imported.push(batch.id);
        acknowledged.push(batch.id);
      } catch (error) {
        const failure = {
          batchId: batch.id,
          code: error && error.code ? String(error.code) : 'import_failed',
          message: safeDiagnostic(error && error.message || String(error))
        };
        failed.push(failure);
        this._record('inbox-import', 'failed', failure);
        // Preserve capture order: do not process later batches until this one
        // succeeds. The successfully imported prefix can still be ACKed now.
        break;
      }
    }
    if (acknowledged.length) {
      const result = await this._request('POST', 'ack', { ids: acknowledged });
      if (!result || result.ok !== true) {
        throw new ConnectivityError('ack_failed', 'Receiver did not confirm the Lab import acknowledgement.');
      }
      this._record('ack', 'import-confirmed', { batchIds: acknowledged });
    }
    return { imported: imported, acknowledged: acknowledged, failed: failed, pending: Math.max(0, inbox.batches.length - acknowledged.length) };
  }
}

class MemoryOutbox {
  constructor(seed) {
    this.batches = new Map();
    (seed || []).forEach(batch => this.batches.set(batch.batchId, clone(batch)));
  }
  async put(batch) {
    validateBatch(batch);
    const existing = this.batches.get(batch.batchId);
    if (existing && JSON.stringify(existing) !== JSON.stringify(batch)) {
      throw new ConnectivityError('outbox_batch_conflict', 'A stable batch ID cannot be reused for different content.');
    }
    if (!existing) this.batches.set(batch.batchId, clone(batch));
  }
  async list() {
    return Array.from(this.batches.values()).map(clone);
  }
  async remove(batchId) {
    this.batches.delete(batchId);
  }
  async count() {
    return this.batches.size;
  }
}

const exported = {
  API_ROOT: API_ROOT,
  ConnectivityEngine: ConnectivityEngine,
  ConnectivityError: ConnectivityError,
  MemoryOutbox: MemoryOutbox,
  safeDiagnostic: safeDiagnostic,
  validateBatch: validateBatch
};

if (typeof module !== 'undefined' && module.exports) module.exports = exported;
if (typeof window !== 'undefined') window.STXConnectivity = exported;
