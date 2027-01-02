import { normalizeProviderSources } from "./source-normalizer.mjs";
import { createProviderDiagnostics } from "./provider-diagnostics.mjs";

const API_ORIGIN = "https://megavid.buzz";
const CDN_HOST = "cdn.anihoshi.tv";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

function positiveInteger(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) throw new Error("MegaVid requires a valid " + label + ".");
  return number;
}

function normalizeMode(value) {
  const mode = String(value || "sub").toLowerCase();
  if (mode !== "sub" && mode !== "dub") throw new Error("MegaVid audio mode must be sub or dub.");
  return mode;
}

function checkedMediaUrl(value) {
  let url;
  try { url = new URL(String(value || "")); } catch (_) { throw new Error("MegaVid returned an invalid media URL."); }
  if (url.protocol !== "https:" || url.username || url.password || url.hostname.toLowerCase() !== CDN_HOST ||
      !/\/video\.mp4$/i.test(url.pathname) || !url.searchParams.get("exp") || !url.searchParams.get("sig")) {
    throw new Error("MegaVid returned a media URL outside the observed signed MP4 format.");
  }
  return url.href;
}

export async function resolveMegaVid({ anilistId, ep, type = "sub" } = {}, deps = {}) {
  const fetchImpl = deps.fetch || fetch;
  const id = positiveInteger(anilistId, "AniList ID");
  const episode = positiveInteger(ep, "episode number");
  const mode = normalizeMode(type);
  const diagnostics = createProviderDiagnostics("MegaVid");
  const episodePage = API_ORIGIN + "/ani/" + id + "/" + episode + "/" + mode;
  const endpoint = episodePage + "/source?refresh=1";

  const payload = await diagnostics.run("source_api", async () => {
    const response = await fetchImpl(endpoint, {
      method: "GET",
      headers: {
        "Accept": "application/json",
        "User-Agent": UA,
        "Referer": episodePage + "?refresh=1"
      },
      redirect: "follow"
    });
    if (!response.ok) throw Object.assign(new Error("MegaVid source API failed (HTTP " + response.status + ")."), { status: response.status, stage: "source_api" });
    const data = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("MegaVid source API returned invalid JSON.");
    if (data.status !== "ok") throw new Error("MegaVid did not resolve this episode (status: " + String(data.status || "missing") + ").");
    return data;
  });

  const mediaUrl = checkedMediaUrl(payload.source);
  const normalized = normalizeProviderSources([{
    url: mediaUrl,
    type: payload.type === "mp4" ? "mp4" : "",
    quality: "auto",
    server: "MegaVid",
    referer: API_ORIGIN + "/"
  }], { provider: "MegaVid", referer: API_ORIGIN + "/" });
  if (!normalized.sources.length) throw new Error("MegaVid MP4 source did not pass Yozora source validation.");

  const tracks = Array.isArray(payload.tracks) ? payload.tracks.slice(0, 16) : [];
  const subtitles = [];
  const seen = new Set();
  for (const track of tracks) {
    const rawUrl = typeof track === "string" ? track : (track?.url || track?.src || track?.file);
    if (typeof rawUrl !== "string") continue;
    let parsed;
    try { parsed = new URL(rawUrl); } catch (_) { continue; }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || seen.has(parsed.href)) continue;
    seen.add(parsed.href);
    subtitles.push({
      url: parsed.href,
      label: String(track?.label || track?.language || track?.lang || "Subtitles").slice(0, 48),
      ...(track?.srclang || track?.lang || track?.language ? { srclang: String(track.srclang || track.lang || track.language).slice(0, 16) } : {}),
      ...(track?.default === true ? { default: true } : {})
    });
    if (subtitles.length >= 12) break;
  }

  normalized.sources[0].subtitles = subtitles;
  const chapters = Array.isArray(payload.chapters) ? payload.chapters : [];
  const chapterRange = kind => {
    const item = chapters.find(chapter => String(chapter?.type || chapter?.name || chapter?.label || "").toLowerCase().includes(kind));
    if (!item) return null;
    const start = Number(item.start !== undefined ? item.start : item.startTime);
    const end = Number(item.end !== undefined ? item.end : item.endTime);
    return Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start ? { start, end } : null;
  };
  const intro = chapterRange("intro");
  const outro = chapterRange("outro");
  if (intro) normalized.sources[0].intro = intro;
  if (outro) normalized.sources[0].outro = outro;
  return {
    provider: "MegaVid",
    found: true,
    sources: normalized.sources,
    subtitles,
    tracks,
    chapters,
    capabilities: { type: "mp4", rangeRequestsObserved: true, audioMode: mode },
    diagnostics: {
      ...diagnostics.snapshot(),
      sourceCount: normalized.sources.length,
      trackCount: tracks.length,
      normalizedSubtitleCount: subtitles.length,
      sourceFlags: { hoshi: payload.hoshi === true, mega: payload.mega === true, animex: payload.animex === true }
    }
  };
}
