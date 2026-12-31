'use strict';

const crypto = require('crypto');

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

class RelayFault extends Error {
  constructor(code, message, status) {
    super(message);
    this.code = code;
    this.status = status || 0;
  }
}

class InMemoryRelay {
  constructor(options) {
    options = options || {};
    this.now = typeof options.now === 'function' ? options.now : function () { return Date.now(); };
    this.pairings = new Map();
    this.batches = new Map();
    this.offline = false;
    this.dropNextEventsResponseAfterCommit = false;
    this.failNextAck = false;
    this.rejectProtocolVersion = false;
  }

  async pair(workspaceId, key, ttlMs) {
    this.pairings.set(key, {
      workspaceId: workspaceId,
      expiresAt: this.now() + (ttlMs || 86400000),
      authenticatedAt: null
    });
    return { ok: true, workspaceId: workspaceId, expiresInSeconds: (ttlMs || 86400000) / 1000 };
  }

  _pair(headers) {
    const key = headers && headers['X-STX-Probe-Key'];
    const pair = this.pairings.get(key);
    if (!pair) throw new RelayFault('pairing_not_found', 'Pairing key not found.', 401);
    if (pair.expiresAt <= this.now()) throw new RelayFault('pairing_expired', 'Pairing key expired.', 401);
    return pair;
  }

  _batchKey(workspaceId, batchId) {
    return workspaceId + ':' + batchId;
  }

  async request(request) {
    if (this.offline) throw new RelayFault('network_offline', 'Relay is unreachable.', 0);
    const method = request.method;
    const action = request.path.split('/').pop();
    if (action === 'receiver-status' && method === 'GET') {
      const pair = this._pair(request.headers);
      return { ok: true, workspaceId: pair.workspaceId, deviceAuthenticatedAt: pair.authenticatedAt ? new Date(pair.authenticatedAt).toISOString() : null, idempotencyVersion: 1 };
    }
    if (action === 'status' && method === 'GET') {
      const pair = this._pair(request.headers);
      pair.authenticatedAt = this.now();
      pair.expiresAt = this.now() + 86400000;
      if (this.rejectProtocolVersion) return { ok: true, workspaceId: pair.workspaceId, idempotencyVersion: 0 };
      return { ok: true, workspaceId: pair.workspaceId, idempotencyVersion: 1 };
    }
    const pair = this._pair(request.headers);
    if (action === 'events' && method === 'POST') {
      const body = request.body;
      const key = this._batchKey(pair.workspaceId, body.batchId);
      const fingerprint = JSON.stringify(body.events);
      const existing = this.batches.get(key);
      if (existing) {
        if (existing.fingerprint !== fingerprint) throw new RelayFault('batch_conflict', 'Batch ID was reused with different content.', 409);
        return { ok: true, batchId: body.batchId, accepted: existing.events.length, duplicate: true };
      }
      const batch = {
        id: body.batchId,
        workspaceId: pair.workspaceId,
        receivedAt: new Date(this.now()).toISOString(),
        events: clone(body.events)
      };
      this.batches.set(key, { fingerprint: fingerprint, events: clone(body.events), batch: batch, acknowledged: false });
      if (this.dropNextEventsResponseAfterCommit) {
        this.dropNextEventsResponseAfterCommit = false;
        throw new RelayFault('response_lost_after_commit', 'Connection closed after relay committed the batch.', 0);
      }
      return { ok: true, batchId: body.batchId, accepted: body.events.length, duplicate: false };
    }
    if (action === 'inbox' && method === 'GET') {
      const pending = [];
      this.batches.forEach(record => {
        if (record.batch.workspaceId === pair.workspaceId && !record.acknowledged) pending.push(clone(record.batch));
      });
      pending.sort((a, b) => a.receivedAt.localeCompare(b.receivedAt) || a.id.localeCompare(b.id));
      return { ok: true, workspaceId: pair.workspaceId, batches: pending };
    }
    if (action === 'ack' && method === 'POST') {
      if (this.failNextAck) {
        this.failNextAck = false;
        throw new RelayFault('ack_network_failure', 'ACK response unavailable.', 0);
      }
      const ids = Array.from(new Set(request.body && Array.isArray(request.body.ids) ? request.body.ids : []));
      ids.forEach(id => {
        const record = this.batches.get(this._batchKey(pair.workspaceId, id));
        if (record) record.acknowledged = true;
      });
      return { ok: true, acknowledged: ids.length };
    }
    throw new RelayFault('not_found', 'Unknown relay endpoint.', 404);
  }

  async snapshot(workspaceId) {
    const result = [];
    this.batches.forEach(record => {
      if (!workspaceId || record.batch.workspaceId === workspaceId) {
        result.push({
          batchId: record.batch.id,
          workspaceId: record.batch.workspaceId,
          acknowledged: record.acknowledged,
          eventCount: record.events.length,
          fingerprint: crypto.createHash('sha256').update(record.fingerprint).digest('hex')
        });
      }
    });
    return result;
  }
}

module.exports = { InMemoryRelay: InMemoryRelay, RelayFault: RelayFault };
