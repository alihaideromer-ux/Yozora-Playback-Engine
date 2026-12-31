const ALLOWED_ORIGINS = new Set([
  "https://feat-lab-investigation-works.yozora-engine-pr-preview.pages.dev",
  "https://yozora-engine-pr-preview.pages.dev"
]);
const PAIRING_TTL_MS = 24 * 60 * 60 * 1000;
const PENDING_BATCH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
function isAllowedOrigin(origin) {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "https:" && (
      ALLOWED_ORIGINS.has(origin) ||
      /^[a-z0-9-]+\.yozora-engine-pr-preview\.pages.dev$/i.test(parsed.hostname)
    );
  } catch (_) {
    return false;
  }
}
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
});
async function digest(value) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash)).map(x => x.toString(16).padStart(2, "0")).join("");
}
function cleanText(value, max = 12000) {
  return String(value == null ? "" : value).slice(0, max)
    .replace(/([?&](?:t|token|access[_-]?token|refresh[_-]?token|api[_-]?key|key|auth|sig|signature|session|device|secret|password|jwt|expires?|exp|policy|hdnts?|hdnea)=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/("(?:token|api[_-]?key|authorization|cookie|set-cookie|secret|password|jwt|access[_-]?token|refresh[_-]?token)"\s*:\s*")[^"]*"/gi, '$1[REDACTED]"');
}
function cleanEvent(event) {
  if (!event || typeof event !== "object" || Array.isArray(event)) return null;
  const details = event.details && typeof event.details === "object" ? event.details : {};
  const safeDetails = {};
  for (const [key, value] of Object.entries(details)) {
    if (/cookie|authorization|password|secret|api.?key/i.test(key)) continue;
    safeDetails[key] = typeof value === "string" ? cleanText(value, key === "body" ? 48000 : 2000) : value;
  }
  return {
    eventId: cleanText(event.eventId, 80),
    capturedAt: Number.isFinite(Number(event.capturedAt)) ? Number(event.capturedAt) : null,
    sessionId: cleanText(event.sessionId, 80),
    time: cleanText(event.time, 40),
    type: cleanText(event.type, 60),
    url: cleanText(event.url, 2000),
    method: cleanText(event.method, 16),
    track: cleanText(event.track, 20),
    trackSource: cleanText(event.trackSource, 80),
    trackConfidence: cleanText(event.trackConfidence, 20),
    details: safeDetails
  };
}
export async function onRequest(context) {
  const request = context.request;
  const origin = request.headers.get("Origin") || "";
  if (origin && !isAllowedOrigin(origin)) return json({ error: "Origin not allowed" }, 403);
  const cors = origin ? {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type,x-stx-probe-key",
    "access-control-max-age": "600",
    "vary": "Origin"
  } : {};
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const db = context.env.STX_PROBE_DB;
  if (!db) return json({ error: "STX probe database is not configured" }, 503, cors);
  const url = new URL(request.url);
  const action = url.pathname.split("/").filter(Boolean).slice(2).join("/") || "";
  try {
    if (action === "pair" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch (_) { return json({ error: "Invalid JSON" }, 400, cors); }
      const workspaceId = String(body.workspaceId || "");
      const key = String(body.key || "");
      if (!/^ws_[a-f0-9]{16,64}$/i.test(workspaceId) || !/^[A-Za-z0-9_-]{32,96}$/.test(key))
        return json({ error: "Workspace ID or pairing key is invalid" }, 400, cors);
      const keyHash = await digest(key);
      const now = Date.now();
      const createdAt = new Date(now).toISOString();
      await db.batch([
        db.prepare("DELETE FROM stx_probe_pairings WHERE expires_at <= ?").bind(now - 30 * 24 * 60 * 60 * 1000),
        db.prepare("DELETE FROM stx_probe_batches WHERE acknowledged_at IS NULL AND expires_at IS NOT NULL AND expires_at <= ?").bind(now),
        db.prepare("INSERT INTO stx_probe_pairings (key_hash, workspace_id, created_at, device_authenticated_at, expires_at) VALUES (?, ?, ?, NULL, ?) ON CONFLICT(key_hash) DO UPDATE SET workspace_id = excluded.workspace_id, created_at = excluded.created_at, device_authenticated_at = NULL, expires_at = excluded.expires_at")
          .bind(keyHash, workspaceId, createdAt, now + PAIRING_TTL_MS)
      ]);
      return json({ ok: true, workspaceId, expiresAt: now + PAIRING_TTL_MS, expiresInSeconds: PAIRING_TTL_MS / 1000 }, 200, cors);
    }

    const key = request.headers.get("X-STX-Probe-Key") || "";
    if (!/^[A-Za-z0-9_-]{32,96}$/.test(key)) return json({ error: "Probe is not paired" }, 401, cors);
    const keyHash = await digest(key);
    const pair = await db.prepare("SELECT workspace_id, device_authenticated_at, expires_at FROM stx_probe_pairings WHERE key_hash = ? LIMIT 1")
      .bind(keyHash).first();
    if (!pair) return json({ error: "Pairing key is not registered on this receiver", code: "pairing_not_found" }, 401, cors);
    if (Number(pair.expires_at) <= Date.now()) return json({ error: "Pairing key has expired; generate a new key in the Lab", code: "pairing_expired" }, 401, cors);

    if (action === "receiver-status" && request.method === "GET") {
      return json({ ok: true, workspaceId: pair.workspace_id, deviceAuthenticatedAt: pair.device_authenticated_at || null, expiresInSeconds: Math.max(0, Math.floor((Number(pair.expires_at) - Date.now()) / 1000)), idempotencyVersion: 1 }, 200, cors);
    }

    if (action === "status" && request.method === "GET") {
      const deviceAuthenticatedAt = new Date().toISOString();
      await db.prepare("UPDATE stx_probe_pairings SET device_authenticated_at = ?, expires_at = ? WHERE key_hash = ?")
        .bind(deviceAuthenticatedAt, Date.now() + PAIRING_TTL_MS, keyHash).run();
      return json({ ok: true, workspaceId: pair.workspace_id, deviceAuthenticatedAt, expiresInSeconds: PAIRING_TTL_MS / 1000, idempotencyVersion: 1 }, 200, cors);
    }

    // Sliding renewal: any valid authenticated activity keeps an active pairing alive.
    if (action !== "status" && (action !== "inbox" || pair.device_authenticated_at)) {
      await db.prepare("UPDATE stx_probe_pairings SET expires_at = ? WHERE key_hash = ?")
        .bind(Date.now() + PAIRING_TTL_MS, keyHash).run();
    }

    if (action === "events" && request.method === "POST") {
      const raw = await request.text();
      if (raw.length > 600000) return json({ error: "Batch too large" }, 413, cors);
      let body;
      try { body = JSON.parse(raw); } catch (_) { return json({ error: "Invalid JSON" }, 400, cors); }
      if (!Array.isArray(body.events) || body.events.length < 1 || body.events.length > 40)
        return json({ error: "Send between 1 and 40 events per batch" }, 400, cors);
      const events = body.events.map(cleanEvent);
      if (events.some(event => !event)) return json({ error: "Every batch item must be a valid event object" }, 400, cors);
      const suppliedBatchId = String(body.batchId || "");
      const id = /^[A-Za-z0-9_-]{8,80}$/.test(suppliedBatchId)
        ? suppliedBatchId
        : Date.now().toString(36) + "-" + crypto.randomUUID();
      const fingerprint = await digest(JSON.stringify(events));
      const receivedAt = new Date().toISOString();
      const insert = await db.prepare("INSERT INTO stx_probe_batches (workspace_id, batch_id, fingerprint, accepted, received_at, events_json, acknowledged_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?) ON CONFLICT(workspace_id, batch_id) DO NOTHING")
        .bind(pair.workspace_id, id, fingerprint, events.length, receivedAt, JSON.stringify(events), Date.now() + PENDING_BATCH_TTL_MS)
        .run();
      if (Number(insert && insert.meta && insert.meta.changes) === 1)
        return json({ ok: true, batchId: id, accepted: events.length, duplicate: false }, 202, cors);
      const existing = await db.prepare("SELECT fingerprint, accepted FROM stx_probe_batches WHERE workspace_id = ? AND batch_id = ? LIMIT 1")
        .bind(pair.workspace_id, id).first();
      if (!existing) return json({ error: "Batch could not be confirmed after insert" }, 503, cors);
      if (existing.fingerprint !== fingerprint)
        return json({ error: "Batch ID was already used for different event content" }, 409, cors);
      return json({ ok: true, batchId: id, accepted: Number(existing.accepted) || 0, duplicate: true }, 202, cors);
    }

    if (action === "inbox" && request.method === "GET") {
      const result = await db.prepare("SELECT batch_id AS id, received_at AS receivedAt, events_json FROM stx_probe_batches WHERE workspace_id = ? AND acknowledged_at IS NULL AND events_json IS NOT NULL AND expires_at > ? ORDER BY received_at ASC LIMIT 1000")
        .bind(pair.workspace_id, Date.now()).all();
      const batches = (result && Array.isArray(result.results) ? result.results : []).map(row => ({
        id: row.id,
        workspaceId: pair.workspace_id,
        receivedAt: row.receivedAt,
        events: JSON.parse(row.events_json)
      }));
      return json({ ok: true, workspaceId: pair.workspace_id, deviceAuthenticatedAt: pair.device_authenticated_at || null, batches }, 200, cors);
    }

    if (action === "ack" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch (_) { return json({ error: "Invalid JSON" }, 400, cors); }
      const ids = Array.isArray(body.ids)
        ? Array.from(new Set(body.ids.slice(0, 1000).filter(id => typeof id === "string" && /^[a-z0-9_-]{8,80}$/i.test(id))))
        : [];
      const acknowledgedAt = new Date().toISOString();
      for (let i = 0; i < ids.length; i += 100) {
        const statements = ids.slice(i, i + 100).map(id =>
          db.prepare("UPDATE stx_probe_batches SET acknowledged_at = ?, events_json = NULL, expires_at = NULL WHERE workspace_id = ? AND batch_id = ? AND acknowledged_at IS NULL")
            .bind(acknowledgedAt, pair.workspace_id, id)
        );
        if (statements.length) await db.batch(statements);
      }
      return json({ ok: true, acknowledged: ids.length }, 200, cors);
    }

    return json({ error: "Unknown STX Probe endpoint" }, 404, cors);
  } catch (_) {
    return json({ error: "STX Probe storage operation failed", stage: "storage" }, 503, cors);
  }
}
