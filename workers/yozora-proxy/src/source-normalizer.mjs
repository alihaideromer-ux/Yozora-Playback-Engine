/**
 * Canonical source validation and normalization for provider adapters.
 * This layer validates metadata; it does not fetch or probe remote media URLs.
 */
function httpUrl(value) {
  if (typeof value !== "string" || value.length > 4096) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (url.username || url.password) return "";
    return url.href;
  } catch (_) { return ""; }
}
function cleanText(value, fallback, max = 80) {
  return String(value || fallback).replace(/[\x00-\x1f\x7f-\x9f]/g, "").trim().slice(0, max) || fallback;
}
function inferType(source, url) {
  const explicit = String(source?.type || "").toLowerCase();
  if (explicit === "hls" || explicit === "mp4") return explicit;
  if (source?.isM3U8 === true || /\.m3u8(?:$|[?#])/i.test(url)) return "hls";
  if (/\.(mp4|m4v)(?:$|[?#])/i.test(url)) return "mp4";
  return "";
}
function normalizeSubtitle(item) {
  const rawUrl = typeof item === "string" ? item : (item?.url || item?.src || item?.file);
  const url = httpUrl(rawUrl);
  if (!url || /\.(ass|ssa)(?:$|[?#])/i.test(url)) return null;
  const label = cleanText(typeof item === "object" ? (item.label || item.lang || item.language || item.srclang) : "", "Subtitles", 48);
  const lang = cleanText(typeof item === "object" ? (item.srclang || item.lang || item.language) : "", "", 16);
  return { url, label, ...(lang ? { srclang:lang } : {}), ...(typeof item === "object" && item.default === true ? { default:true } : {}) };
}

/**
 * Accepts a source object or array and returns only validated canonical sources.
 * Invalid entries are skipped; diagnostics explain why each was rejected.
 */
export function normalizeProviderSources(input, defaults = {}) {
  const candidates = Array.isArray(input) ? input : (input ? [input] : []);
  const sources = [];
  const rejected = [];
  const seen = new Set();
  for (const candidate of candidates.slice(0, 16)) {
    const url = httpUrl(candidate?.url || candidate?.file || candidate?.src);
    if (!url) {
      rejected.push({ reason:"invalid_source_url" });
      continue;
    }
    const type = inferType(candidate, url);
    if (!type) {
      rejected.push({ reason:"unsupported_or_unknown_media_type" });
      continue;
    }
    if (seen.has(url)) continue;
    seen.add(url);
    const referer = httpUrl(candidate?.referer || defaults.referer || "");
    const tracks = Array.isArray(candidate?.subtitles) ? candidate.subtitles :
      (Array.isArray(candidate?.tracks) ? candidate.tracks : []);
    const subtitles = [];
    const subtitleSeen = new Set();
    for (const item of tracks.slice(0, 16)) {
      const normalized = normalizeSubtitle(item);
      if (!normalized || subtitleSeen.has(normalized.url)) continue;
      subtitleSeen.add(normalized.url);
      subtitles.push(normalized);
      if (subtitles.length >= 12) break;
    }
    sources.push({
      url,
      type,
      isM3U8:type === "hls",
      quality:cleanText(candidate?.quality, "auto", 24),
      server:cleanText(candidate?.server || candidate?.provider || defaults.server || defaults.provider, "Unknown", 48),
      ...(referer ? { referer } : {}),
      subtitles
    });
    if (sources.length >= 8) break;
  }
  return {
    sources,
    diagnostics: {
      inputCount:candidates.length,
      acceptedCount:sources.length,
      rejectedCount:rejected.length,
      rejected
    }
  };
}
