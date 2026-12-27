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

function extractArrayDetails(html, key) {
  const pattern = new RegExp('\\\\?"' + key + '\\\\?"\\s*:\\s*\\[', "i");
  const match = pattern.exec(html);
  if (!match) return { found: false, parsed: false, items: [] };
  const start = match.index + match[0].length - 1;
  const rawPreview = html.slice(start, Math.min(html.length, start + 1800));
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === "\\\\") escaped = true;
      else if (ch === '"') quoted = false;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === "[") depth++;
    else if (ch === "]" && --depth === 0) {
      const raw = html.slice(start, i + 1)
        .replace(/\\\\u0026/g, "&")
        .replace(/\\\\\\\"/g, '"')
        .replace(/\\\\\\\\/g, "\\\\");
      try {
        const items = JSON.parse(raw);
        return { found: true, parsed: Array.isArray(items), items: Array.isArray(items) ? items : [], rawPreview, parseError: "", parseMode: "json" };
      } catch (directError) {
        // Anime-Dunya embeds this array inside an escaped Next.js serialized
        // payload. Decode one JSON-string layer, then parse the resulting array.
        try {
          const decoded = JSON.parse('"' + raw + '"');
          const items = JSON.parse(decoded);
          return { found: true, parsed: Array.isArray(items), items: Array.isArray(items) ? items : [], rawPreview, parseError: "", parseMode: "escaped-json" };
        } catch (escapedError) {
          return {
            found: true,
            parsed: false,
            items: [],
            rawPreview,
            parseError: "direct: " + String(directError && directError.message || directError) + " | escaped: " + String(escapedError && escapedError.message || escapedError)
          };
        }
      }
    }
  }
  return { found: true, parsed: false, items: [], rawPreview, parseError: "Unterminated serialized array" };
}

function extractObject(html, key) {
  const pattern = new RegExp('\\\\?"' + key + '\\\\?"\\s*:\\s*\\{', "i");
  const match = pattern.exec(html);
  if (!match) return null;
  const start = match.index + match[0].length - 1;
  let depth = 0, quoted = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    // Next.js Flight payloads escape the JSON object's structural quotes.
    // Treat \\" as a quote delimiter while scanning the embedded object.
    if (ch === "\\\\" && html[i + 1] === '"') {
      quoted = !quoted;
      i++;
      continue;
    }
    if (ch === '"') {
      quoted = !quoted;
      continue;
    }
    if (!quoted) {
      if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) {
        const raw = html.slice(start, i + 1)
          .replace(/\\\\u0026/g, "&")
          .replace(/\\\\\"/g, '"')
          .replace(/\\\\\\\\/g, "\\\\");
        try { return JSON.parse(raw); } catch (_) { return null; }
      }
    }
  }
  return null;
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
  const seriesUrl = BASE + "/en/anime/" + malId;
  const seriesHtml = await requestText(seriesUrl);
  const episodeData = extractArrayDetails(seriesHtml, "episodes");
  const episodes = episodeData.items;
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
        episodeSamples: sample
      }
    };
  }

  const watchUrl = BASE + "/en/play/" + malId + "/" + episode;
  const watchHtml = await requestText(watchUrl, seriesUrl);
  const stream = extractObject(watchHtml, "stream");
  let streamUrl = validHttpUrl(stream && stream.source);
  if (!streamUrl) {
    const fallback = watchHtml.match(/"source"\\s*:\\s*"([^"]+)"/);
    if (fallback) streamUrl = validHttpUrl(fallback[1].replace(/\\\\/g, ""));
  }
  if (!streamUrl) {
    const error = new Error("AnimeDunya did not return a direct stream for episode " + episode + ".");
    error.status = 404;
    throw error;
  }
  const subtitles = Array.isArray(stream.subtitles) ? stream.subtitles.map(item => ({
    url: validHttpUrl(item.src),
    label: String(item.label || item.srclang || "Subtitle"),
    srclang: String(item.srclang || ""),
    default: Boolean(item.default)
  })).filter(item => item.url) : [];

  return {
    provider: "AnimeDunya",
    found: true,
    available: true,
    malId,
    episode,
    sources: [{
      url: streamUrl,
      type: "hls",
      isM3U8: true,
      quality: "auto",
      server: "AnimeDunya",
      referer: BASE + "/",
      subtitles
    }]
  };
}
