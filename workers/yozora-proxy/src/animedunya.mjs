import { extractEmbeddedJson } from "./extraction.mjs";
import { createProviderDiagnostics } from "./provider-diagnostics.mjs";
import { normalizeProviderSources } from "./source-normalizer.mjs";
const BASE = "https://anime-dunya.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function requestText(url, referer) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": UA,
      "Accept": "text/html,application/xhtml+xml,application/json,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      ...(referer ? { Referer: referer } : {})
    },
    redirect: "follow"
  });
  const body = await response.text();
  if (!response.ok) {
    const error = new Error("AnimeDunya HTTP " + response.status + " · " + url);
    error.status = response.status;
    error.rawBody = body.slice(0, 500);
    throw error;
  }
  return body;
}

function resolveMalId(suppliedMalId) {
  const known = Number(suppliedMalId);
  if (Number.isSafeInteger(known) && known > 0) return known;
  const error = new Error("AnimeDunya requires a MAL ID. Resolve AniList identity before provider lookup.");
  error.status = 422;
  throw error;
}

function validHttpUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return (url.protocol === "https:" || url.protocol === "http:") ? url.href : "";
  } catch (_) { return ""; }
}

export async function resolveAnimeDunya(options = {}) {
  const type = String(options.type || "sub").toLowerCase();
  if (type !== "sub") throw new Error("AnimeDunya currently supports Sub only.");
  const episode = Number(options.ep);
  if (!Number.isSafeInteger(episode) || episode < 1) throw new Error("Invalid AnimeDunya episode number.");

  const malId = resolveMalId(options.malId);
  const diagnostics = createProviderDiagnostics("AnimeDunya");
  const seriesUrl = BASE + "/en/anime/" + malId;
  const seriesHtml = await diagnostics.run("series_page_fetch", () => requestText(seriesUrl));
  const episodeData = await diagnostics.run("episode_data_extraction", () => extractEmbeddedJson(seriesHtml, "episodes", "array"));
  const episodes = Array.isArray(episodeData.value) ? episodeData.value : [];
  // The watch page is addressable by series ID + episode number; its server-rendered
  // player props contain the actual HLS URL. Do not require a streamId in the
  // catalogue episode record before requesting that page.
  const match = episodes.find(item => item && Number(item.episodeNumber ?? item.episode ?? item.number) === episode);
  if (!match) {
    const sample = episodes.slice(0, 3).map(item => ({
      keys: item && typeof item === "object" ? Object.keys(item).slice(0, 20) : [],
      episodeNumber: item ? (item.episodeNumber ?? item.episode ?? item.number ?? null) : null,
      streamIdPresent: Boolean(item && (item.streamId ?? item.stream_id) != null),
      streamIdType: item && (item.streamId ?? item.stream_id) != null ? typeof (item.streamId ?? item.stream_id) : "missing"
    }));
    return {
      provider: "AnimeDunya", found: true, available: false, reason: "episode_not_found", malId, episode,
      diagnostics: {
        seriesPageBytes: new TextEncoder().encode(seriesHtml).length,
        episodesArrayFound: episodeData.found,
        episodesParseSucceeded: episodeData.parsed,
        episodesParseError: episodeData.parseError || "",
        episodesParseMode: episodeData.parseMode || "",
        episodesRawPreview: episodeData.rawPreview || "",
        extractedEpisodeCount: episodes.length,
        firstEpisodeKeys: sample[0] ? sample[0].keys : [],
        episodeSamples: sample,
        stages: diagnostics.snapshot().stages
      }
    };
  }

  const watchUrl = BASE + "/en/play/" + malId + "/" + episode;
  const watchHtml = await diagnostics.run("watch_page_fetch", () => requestText(watchUrl, seriesUrl));
  const streamData = await diagnostics.run("stream_object_extraction", () => extractEmbeddedJson(watchHtml, "stream", "object"));
  const stream = streamData.parsed ? streamData.value : null;
  let streamUrl = validHttpUrl(stream && stream.source);
  if (!streamUrl) {
    const fallback = watchHtml.match(/"source"\\s*:\\s*"([^"]+)"/);
    if (fallback) streamUrl = validHttpUrl(fallback[1].replace(/\\\\/g, ""));
  }
  if (!streamUrl) {
    const error = new Error("AnimeDunya did not return a direct stream for episode " + episode + ".");
    error.status = 404;
    error.diagnostics = { ...diagnostics.snapshot(), streamObjectFound: streamData.found, streamObjectParsed: streamData.parsed, streamParseError: streamData.parseError || "", streamParseMode: streamData.parseMode || "" };
    throw error;
  }
  const subtitles = await diagnostics.run("subtitle_normalization", () => Array.isArray(stream.subtitles) ? stream.subtitles.map(item => ({
    url: validHttpUrl(item.src),
    label: String(item.label || item.srclang || "Subtitle"),
    srclang: String(item.srclang || ""),
    default: Boolean(item.default)
  })).filter(item => item.url) : []);

  const normalized = await diagnostics.run("source_validation", () => normalizeProviderSources([{
    url:streamUrl,
    type:"hls",
    isM3U8:true,
    quality:"auto",
    server:"AnimeDunya",
    referer:BASE + "/",
    subtitles,
    intro:stream.intro||stream.intro_data||null,
    outro:stream.outro||stream.outro_data||null,
    skip_data:stream.skip_data||stream.skipData||null
  }], { provider:"AnimeDunya", referer:BASE + "/" }));
  if (!normalized.sources.length) {
    const error = new Error("AnimeDunya did not return a valid playable source.");
    error.status = 422;
    error.diagnostics = { ...diagnostics.snapshot(), sourceValidation:normalized.diagnostics };
    throw error;
  }

  return {
    provider: "AnimeDunya",
    found: true,
    available: true,
    malId,
    episode,
    diagnostics: { ...diagnostics.snapshot(), sourceValidation:normalized.diagnostics },
    sources: normalized.sources
  };
}
