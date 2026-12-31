const ALLOWED_ORIGINS = new Set([
  "https://feat-lab-investigation-works.yozora-engine-pr-preview.pages.dev",
  "https://yozora-engine-pr-preview.pages.dev"
]);
function isAllowedOrigin(origin) {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "https:" && (
      ALLOWED_ORIGINS.has(origin) ||
      /^[a-z0-9-]+\.yozora-engine-pr-preview\.pages\.dev$/i.test(parsed.hostname)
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
  const kv = context.env.STX_PROBE_KV;
  if (!kv) return json({ error: "STX probe storage is not configured" }, 503, cors);
  const url = new URL(request.url);
  const action = url.pathname.split("/").filter(Boolean).slice(2).join("/") || "";
  if (action === "pair" && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch (_) { return json({ error: "Invalid JSON" }, 400, cors); }
    const workspaceId = String(body.workspaceId || "");
    const key = String(body.key || "");
    if (!/^ws_[a-f0-9]{16,64}$/i.test(workspaceId) || !/^[A-Za-z0-9_-]{32,96}$/.test(key))
      return json({ error: "Workspace ID or pairing key is invalid" }, 400, cors);
    let keyHash;
    try {
      keyHash = await digest(key);
    } catch (_) {
      return json({ error: "Pairing key hashing failed", stage: "key-hash" }, 500, cors);
    }
    try {
      await kv.put("pair:" + keyHash, JSON.stringify({ workspaceId, createdAt: new Date().toISOString(), deviceAuthenticatedAt: null }), { expirationTtl: 3600 });
    } catch (_) {
      return json({ error: "Pairing record could not be saved to STX_PROBE_KV", stage: "kv-put" }, 500, cors);
    }
    return json({ ok: true, expiresInSeconds: 3600 }, 200, cors);
  }
  const key = request.headers.get("X-STX-Probe-Key") || "";
  if (!/^[A-Za-z0-9_-]{32,96}$/.test(key)) return json({ error: "Probe is not paired" }, 401, cors);
  const keyHash = await digest(key);
  const pairRaw = await kv.get("pair:" + keyHash);
  if (!pairRaw) return json({ error: "Pairing expired or revoked" }, 401, cors);
  const pair = JSON.parse(pairRaw);
  if (action === "status" && request.method === "GET") {
    // The APK calls this only after the user pastes the Lab key and taps CONNECT STX.
    // Persist successful authentication so the Lab can distinguish a prepared key from an authenticated probe.
    const deviceAuthenticatedAt = new Date().toISOString();
    await kv.put("pair:" + keyHash, JSON.stringify({ ...pair, deviceAuthenticatedAt }), { expirationTtl: 3600 });
    return json({ ok: true, workspaceId: pair.workspaceId, deviceAuthenticatedAt, expiresInSeconds: 3600, idempotencyVersion: 1 }, 200, cors);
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
    // Scope delivery receipts to the workspace, not the one-hour pairing key.
    // This preserves deduplication when a probe reconnects with a newly issued key.
    const storageKey = "inbox:" + pair.workspaceId + ":" + id;
    const receiptKey = "receipt:" + pair.workspaceId + ":" + id;
    const fingerprint = await digest(JSON.stringify(events));
    const receiptRaw = await kv.get(receiptKey);
    if (receiptRaw) {
      const receipt = JSON.parse(receiptRaw);
      if (receipt.fingerprint !== fingerprint)
        return json({ error: "Batch ID was already used for different event content" }, 409, cors);
      if (!receipt.acknowledged && Array.isArray(receipt.events) && !(await kv.get(storageKey))) {
        // If the inbox item expired just before its pending receipt, restore it from the receipt.
        await kv.put(storageKey, JSON.stringify({
          id,
          workspaceId: pair.workspaceId,
          receivedAt: receipt.receivedAt || new Date().toISOString(),
          fingerprint,
          events: receipt.events
        }), { expirationTtl: 2592000 });
      }
      return json({ ok: true, batchId: id, accepted: receipt.accepted, duplicate: true }, 202, cors);
    }
    const existing = await kv.get(storageKey);
    if (existing) {
      const saved = JSON.parse(existing);
      const savedFingerprint = saved.fingerprint || await digest(JSON.stringify(saved.events));
      if (savedFingerprint !== fingerprint)
        return json({ error: "Batch ID was already used for different event content" }, 409, cors);
      await kv.put(receiptKey, JSON.stringify({
        id, fingerprint, accepted: saved.events.length, workspaceId: pair.workspaceId,
        receivedAt: saved.receivedAt || new Date().toISOString(),
        events: saved.events,
        acknowledged: false
      }), { expirationTtl: 2592000 });
      return json({ ok: true, batchId: id, accepted: saved.events.length, duplicate: true }, 202, cors);
    }
    const receivedAt = new Date().toISOString();
    await kv.put(storageKey, JSON.stringify({
      id,
      workspaceId: pair.workspaceId,
      receivedAt,
      fingerprint,
      events
    }), { expirationTtl: 2592000 });
    // Pending receipts retain the batch so an expiring inbox item can be restored on retry.
    // Lab ACK removes the payload and promotes the small receipt to a permanent dedupe marker.
    await kv.put(receiptKey, JSON.stringify({
      id, fingerprint, accepted: events.length, workspaceId: pair.workspaceId,
      receivedAt, events, acknowledged: false
    }), { expirationTtl: 2592000 });
    return json({ ok: true, batchId: id, accepted: events.length, duplicate: false }, 202, cors);
  }
  if (action === "inbox" && request.method === "GET") {
    const listed = await kv.list({ prefix: "inbox:" + pair.workspaceId + ":", limit: 1000 });
    const batches = [];
    for (const item of listed.keys) {
      const value = await kv.get(item.name);
      if (value) batches.push(JSON.parse(value));
    }
    batches.sort((a, b) => String(a.receivedAt || "").localeCompare(String(b.receivedAt || "")));
    return json({ ok: true, workspaceId: pair.workspaceId, deviceAuthenticatedAt: pair.deviceAuthenticatedAt || null, batches }, 200, cors);
  }
  if (action === "ack" && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch (_) { return json({ error: "Invalid JSON" }, 400, cors); }
    const ids = Array.isArray(body.ids) ? body.ids.slice(0, 1000) : [];
    for (const id of ids) {
      if (typeof id !== "string" || !/^[a-z0-9-]{8,80}$/i.test(id)) continue;
      const receiptKey = "receipt:" + pair.workspaceId + ":" + id;
      const receiptRaw = await kv.get(receiptKey);
      if (receiptRaw) {
        const receipt = JSON.parse(receiptRaw);
        receipt.acknowledged = true;
        receipt.acknowledgedAt = new Date().toISOString();
        delete receipt.events;
        // Rewriting without an expiry keeps the compact dedupe marker after Lab import.
        await kv.put(receiptKey, JSON.stringify(receipt));
      }
      await kv.delete("inbox:" + pair.workspaceId + ":" + id);
    }
    return json({ ok: true, acknowledged: ids.length }, 200, cors);
  }
  return json({ error: "Unknown STX Probe endpoint" }, 404, cors);
}
