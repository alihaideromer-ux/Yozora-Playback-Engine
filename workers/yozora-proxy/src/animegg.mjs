import { normalizeProviderSources } from "./source-normalizer.mjs";

const BASE = "https://www.animegg.org";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const RESOLUTION_BUDGET_MS = 26000;
const UPSTREAM_TIMEOUT_MS = 6000;
const SERIES_PAGE_TIMEOUT_MS = 10000;
function decode(value) {
  return String(value || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
function stripTags(value) {
  return decode(String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).trim();
}
function attr(tag, name) {
  const match = String(tag || "").match(new RegExp("\\b" + name + "=[\"']([^\"']*)[\"']", "i"));
  return match ? decode(match[1]) : "";
}
function norm(value) {
  return String(value || "").toLowerCase().normalize("NFKC").normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "").trim();
}
function titleScore(query, candidate, slug) {
  const q = norm(query), a = norm(candidate), s = norm(String(slug || "").replace(/-/g, " "));
  if (!q) return 0;
  if (q === a || q === s) return 100;
  if (a.indexOf(q) !== -1 || q.indexOf(a) !== -1 || s.indexOf(q) !== -1 || q.indexOf(s) !== -1) return 88;
  const words = String(query).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const candidateWords = String(candidate + " " + slug).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const hits = words.filter(word => candidateWords.indexOf(word) !== -1).length;
  return Math.round(75 * hits / Math.max(words.length, 1));
}
async function fetchHtml(url, referer, stage = "upstream_request", deadlineAt = Date.now() + RESOLUTION_BUDGET_MS) {
  const target = /^https?:\/\//i.test(url) ? url : new URL(url, BASE).toString();
  const parsed = new URL(target);
  if (parsed.origin !== BASE) throw new Error("AnimeGG request escaped the provider origin");
  const startedAt = Date.now();
  const remainingMs = deadlineAt - startedAt;
  if (remainingMs <= 0) {
    const error = new Error("AnimeGG resolution deadline exceeded at " + stage + " · " + parsed.pathname);
    error.stage = stage;
    error.status = 504;
    error.diagnostics = { stage, pathname: parsed.pathname, elapsedMs: 0, timeoutMs: 0, failure: "resolution_deadline_exceeded" };
    throw error;
  }
  // The series listing is larger than episode/embed pages; give only this stage more time.
  const stageTimeoutMs = stage === "series_page" ? SERIES_PAGE_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS;
  const timeoutMs = Math.min(stageTimeoutMs, remainingMs);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let phase = "response_headers";
  let responseStatus = null;
  let contentLength = null;
  try {
    const response = await fetch(target, {
      signal: controller.signal,
      headers: {
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": referer || BASE + "/"
      }
    });
    responseStatus = response.status;
    contentLength = response.headers?.get?.("content-length") || null;
    if (!response.ok) {
      const elapsedMs = Date.now() - startedAt;
      const error = new Error("AnimeGG HTTP " + response.status + " at " + parsed.pathname +
        " · stage=" + stage + " · " + elapsedMs + "ms");
      error.stage = stage;
      error.status = 502;
      error.diagnostics = { stage, pathname: parsed.pathname, elapsedMs, httpStatus: response.status, timeoutMs, phase: "response_headers", contentLength };
      throw error;
    }
    phase = "response_body";
    const body = await response.text();
    return body;
  } catch (cause) {
    if (cause && cause.stage) throw cause;
    const elapsedMs = Date.now() - startedAt;
    const timedOut = controller.signal.aborted;
    const error = new Error("AnimeGG " + (timedOut ? "upstream timeout" : "upstream request failed") +
      " at " + stage + " · " + parsed.pathname + " · " + phase + " · " + elapsedMs + "ms");
    error.stage = stage;
    error.status = 502;
    error.diagnostics = {
      stage, pathname: parsed.pathname, elapsedMs, timeoutMs, phase,
      httpStatus: responseStatus, contentLength,
      failure: timedOut ? "timeout" : String(cause?.message || cause || "network_error").slice(0, 120)
    };
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
export async function diagnoseAnimeGG({ query = "Black Clover", slug = "black-clover-tv" } = {}) {
  const safeQuery = String(query || "").trim().slice(0, 80) || "Black Clover";
  const safeSlug = String(slug || "").trim();
  if (!/^[a-z0-9-]{1,140}$/i.test(safeSlug)) throw new Error("Invalid AnimeGG diagnostic series ID");
  const checks = [
    { host: "www.animegg.org", path: "/search/auto/?q=" + encodeURIComponent(safeQuery), stage: "catalogue_search" },
    { host: "animegg.org", path: "/search/auto/?q=" + encodeURIComponent(safeQuery), stage: "catalogue_search" },
    { host: "www.animegg.org", path: "/series/" + encodeURIComponent(safeSlug), stage: "series_page" },
    { host: "animegg.org", path: "/series/" + encodeURIComponent(safeSlug), stage: "series_page" }
  ];
  const results = await Promise.all(checks.map(async check => {
    const origin = "https://" + check.host;
    const target = origin + check.path;
    const startedAt = Date.now();
    const controller = new AbortController();
    const timeoutMs = 5000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(target, {
        method: "GET",
        signal: controller.signal,
        headers: {
          "User-Agent": UA,
          "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          "Referer": origin + "/"
        }
      });
      const result = {
        host: check.host, stage: check.stage, pathname: check.path.split("?")[0],
        elapsedMs: Date.now() - startedAt, timeoutMs,
        httpStatus: response.status,
        contentType: response.headers.get("content-type"),
        contentLength: response.headers.get("content-length")
      };
      try { await response.body?.cancel(); } catch (_) {}
      return result;
    } catch (error) {
      return {
        host: check.host, stage: check.stage, pathname: check.path.split("?")[0],
        elapsedMs: Date.now() - startedAt, timeoutMs,
        failure: controller.signal.aborted ? "timeout" : String(error?.message || error).slice(0, 120)
      };
    } finally {
      clearTimeout(timer);
    }
  }));
  return { provider: "AnimeGG", diagnostic: "hostname_connectivity", results };
}
function parseSearch(data) {
  if (!Array.isArray(data)) return [];
  const results = [];
  for (const item of data) {
    const title = String(item?.name || item?.value || "").trim();
    const href = String(item?.url || "").trim();
    const slugMatch = href.match(/^\/series\/([^/?#]+)/i);
    if (!title || !slugMatch) continue;
    results.push({ slug: slugMatch[1], title, id: item?.id ?? null });
  }
  return results;
}
export async function searchAnimeGG(query, options = {}) {
  const deadlineAt = options.deadlineAt || Date.now() + RESOLUTION_BUDGET_MS;
  const value = String(query || "").trim().slice(0, 120);
  if (value.length < 2) return { provider: "AnimeGG", results: [] };
  const json = await fetchHtml("/search/auto/?q=" + encodeURIComponent(value), BASE + "/", "catalogue_search", deadlineAt);
  let payload;
  try { payload = JSON.parse(json); }
  catch (_) {
    const error = new Error("AnimeGG returned invalid autocomplete JSON");
    error.stage = "catalogue_search";
    error.status = 502;
    error.diagnostics = { stage: "catalogue_search", pathname: "/search/auto/", failure: "invalid_json" };
    throw error;
  }
  const results = parseSearch(payload).map(item => ({
    id: Number.isSafeInteger(Number(item.id)) ? Number(item.id) : 0,
    malId: null, title: item.title, path: item.slug,
    provider: "AnimeGG", providerId: item.slug, score: titleScore(value, item.title, item.slug)
  })).filter(item => item.score >= 45).sort((a, b) => b.score - a.score).slice(0, 12);
  return { provider: "AnimeGG", results };
}
function parseEpisodes(html, slug) {
  const pageTitle = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
  const isDubVariant = /(?:^|[-\s(])dub(?:bed)?(?:$|[-\s)])/i.test(String(slug || '') + ' ' + stripTags(pageTitle));
  const episodes = [];
  for (const match of String(html || "").matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
    const block = match[1];
    if (!/\banm_det_pop\b/i.test(block)) continue;
    const anchor = block.match(/<a\b[^>]*class=["'][^"']*\banm_det_pop\b[^"']*["'][^>]*>/i);
    if (!anchor) continue;
    const href = attr(anchor[0], "href").replace(/#.*$/, "");
    if (!href) continue;
    const strong = stripTags(block.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i)?.[1] || "");
    const numberMatch = strong.match(/(\d+)\s*$/);
    if (!numberMatch) continue;
    const number = Number(numberMatch[1]);
    if (!Number.isSafeInteger(number) || number < 1) continue;
    const title = stripTags(block.match(/<i\b[^>]*class=["'][^"']*\banititle\b[^>]*>([\s\S]*?)<\/i>/i)?.[1] || "") || strong || ("Episode " + number);
    episodes.push({ number, title, href, hasSub: /\bbtn-subbed\b/i.test(block), hasDub: /\bbtn-dubbed\b/i.test(block) || (!/\bbtn-subbed\b|\bbtn-dubbed\b/i.test(block) && isDubVariant) });
  }
  const seen = new Set();
  return episodes.sort((a, b) => a.number - b.number).filter(item => {
    if (seen.has(item.number)) return false;
    seen.add(item.number);
    return true;
  });
}
function parseTabs(html, audio) {
  const tabs = [];
  for (const match of String(html || "").matchAll(/<a\b[^>]*data-toggle=["']tab["'][^>]*>/gi)) {
    const tag = match[0], embedId = attr(tag, "data-id");
    if (!embedId) continue;
    const version = attr(tag, "data-version") || "subbed";
    if (/^raw$/i.test(version)) continue;
    if ((/^dub/i.test(version) ? "dub" : "sub") !== audio) continue;
    tabs.push({ embedId, server: attr(tag, "data-mirror") || "AnimeGG" });
  }
  return tabs;
}
function extractField(block, name) {
  const match = String(block || "").match(new RegExp("\\b" + name + "\\s*:\\s*(['\"])(.*?)\\1", "i"));
  return match ? match[2] : "";
}
function decodeBackup(value) {
  if (!value) return "";
  try {
    const decoded = atob(value);
    try { return decodeURIComponent(decoded); } catch (_) { return decoded; }
  } catch (_) { return ""; }
}
function parseVideoSources(html) {
  const match = String(html || "").match(/var\s+videoSources\s*=\s*(\[[\s\S]*?\]);/i);
  if (!match) return [];
  let parsed = [];
  try {
    const asJson = match[1]
      .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":')
      .replace(/:\s*'([^']*)'/g, ': "$1"');
    parsed = JSON.parse(asJson);
  } catch (_) { return []; }
  return parsed.map(item => ({
    quality: item.label || "unknown",
    file: item.file ? String(item.file) : "",
    backup: decodeBackup(item.bk || "")
  })).filter(item => item.file || item.backup);
}
async function scrapeEpisode(ep, audio, deadlineAt) {
  const watchHtml = await fetchHtml(ep.href, BASE + "/", "episode_watch_page", deadlineAt);
  const tabs = parseTabs(watchHtml, audio);
  if (!tabs.length) throw new Error("AnimeGG has no " + audio.toUpperCase() + " server for episode " + ep.number);
  const sources = [], seen = new Set();
  for (const tab of tabs) {
    const embedHtml = await fetchHtml("/embed/" + encodeURIComponent(tab.embedId), BASE + "/", "embed_page", deadlineAt);
    for (const candidate of parseVideoSources(embedHtml)) {
      [candidate.file, candidate.backup].filter(Boolean).forEach(raw => {
        let parsed;
        try { parsed = new URL(raw, BASE); } catch (_) { return; }
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return;
        const key = parsed.toString();
        if (seen.has(key)) return;
        seen.add(key);
        const type = /\.m3u8(?:$|\?)/i.test(key) ? "hls" : (/\.mp4(?:$|\?)/i.test(key) ? "mp4" : "unknown");
        if (type !== "unknown") sources.push({
          url: key, referer: BASE + "/", quality: candidate.quality,
          server: tab.server, audio, type
        });
      });
    }
  }
  return sources;
}
export async function resolveAnimeGG({ title, providerId, ep, type = "sub" }) {
  const query = String(title || "").trim().slice(0, 160), episode = Number(ep);
  const audio = type === "dub" ? "dub" : "sub";
  if (!query || !Number.isSafeInteger(episode) || episode < 1) throw new Error("An anime title and valid episode number are required");
  const deadlineAt = Date.now() + RESOLUTION_BUDGET_MS;
  let slug = String(providerId || "").trim();
  if (slug && !/^[a-z0-9-]{1,140}$/i.test(slug)) throw new Error("Invalid AnimeGG series ID");
  if (!slug) {
    const found = await searchAnimeGG(query, { deadlineAt }), ranked = found.results.slice().sort((a, b) => b.score - a.score);
    if (!ranked.length || ranked[0].score < 65 || (ranked[1] && ranked[0].score - ranked[1].score < 8)) {
      throw new Error("AnimeGG could not find a confident series match");
    }
    slug = ranked[0].providerId;
  }
  const seriesHtml = await fetchHtml("/series/" + encodeURIComponent(slug), BASE + "/", "series_page", deadlineAt);
  const episodes = parseEpisodes(seriesHtml, slug), selected = episodes.find(item => item.number === episode);
  if (!selected) return { provider: "AnimeGG", found: true, available: false, reason: "episode_not_found" };
  if (audio === "sub" && !selected.hasSub) return { provider: "AnimeGG", found: true, available: false, reason: "sub_not_available" };
  if (audio === "dub" && !selected.hasDub) return { provider: "AnimeGG", found: true, available: false, reason: "dub_not_available" };
  const candidates = await scrapeEpisode(selected, audio, deadlineAt);
  const normalized = normalizeProviderSources(candidates, { provider:"AnimeGG", referer:BASE + "/" });
  if (!normalized.sources.length) {
    const reason = normalized.diagnostics.rejected.map(item => item.reason).join(", ");
    throw new Error("AnimeGG returned no valid HLS or MP4 sources for episode " + episode +
      (reason ? ". Source validation: " + reason : ""));
  }
  const sources = normalized.sources.map((source, index) => ({
    ...source,
    provider:"AnimeGG",
    audio:candidates[index]?.audio || audio
  }));
  return { provider: "AnimeGG", found: true, available: true, title: selected.title || query, episode, type: audio, sources };
}
