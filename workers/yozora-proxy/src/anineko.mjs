import { normalizeProviderSources } from "./source-normalizer.mjs";

const BASE = "https://anineko.to";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const EMBED_HOSTS = ["anineko.to","vibeplayer.site","bibiemb.xyz","otakuvid.online"];

function decode(value) {
  return String(value || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
function stripTags(value) {
  return decode(String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).trim();
}
function attr(tag, name) {
  const match = String(tag || "").match(new RegExp("\\b" + name + "\\s*=\\s*[\"']([^\"']*)[\"']", "i"));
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
  if (a.includes(q) || q.includes(a) || s.includes(q) || q.includes(s)) return 88;
  const words = String(query).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const candidateWords = String(candidate + " " + slug).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const hits = words.filter(word => candidateWords.includes(word)).length;
  return Math.round(75 * hits / Math.max(words.length, 1));
}
function allowedEmbedHost(host) {
  const value = String(host || "").toLowerCase().replace(/\.$/, "");
  return EMBED_HOSTS.some(domain => value === domain || value.endsWith("." + domain));
}
function allowedProviderHost(host) {
  const value = String(host || "").toLowerCase().replace(/\.$/, "");
  return value === "anineko.to" || value === "www.anineko.to";
}
async function fetchPage(url, referer, signal, allowEmbed = false) {
  let target = /^https?:\/\//i.test(url) ? url : new URL(url, BASE).toString();
  const approved = allowEmbed ? allowedEmbedHost : allowedProviderHost;
  for (let redirects = 0; redirects <= 4; redirects++) {
    const parsed = new URL(target);
    if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !approved(parsed.hostname)) {
      throw new Error("AniNeko request escaped its approved provider hosts");
    }
    const response = await fetch(target, {
      headers: {
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": referer || BASE + "/"
      },
      redirect: "manual",
      signal
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("Location");
      if (!location || redirects === 4) throw new Error("AniNeko redirect limit exceeded");
      const next = new URL(location, target);
      if ((next.protocol !== "https:" && next.protocol !== "http:") || !approved(next.hostname)) {
        throw new Error("AniNeko redirected outside its approved provider hosts");
      }
      target = next.toString();
      continue;
    }
    if (!response.ok) throw new Error("AniNeko HTTP " + response.status + " at " + parsed.pathname);
    return await response.text();
  }
  throw new Error("AniNeko redirect limit exceeded");
}
function parseSearch(html) {
  const results = [];
  for (const cardMatch of String(html || "").matchAll(/<article\b[^>]*class\s*=\s*["'][^"']*\bnv-anime-card\b[^"']*["'][^>]*>([\s\S]*?)<\/article>/gi)) {
    const card = cardMatch[1];
    const heading = card.match(/<h3\b[^>]*class\s*=\s*["'][^"']*\bnv-anime-title\b[^"']*["'][^>]*>([\s\S]*?)<\/h3>/i);
    const anchor = (heading && heading[1].match(/<a\b[^>]*>/i)) ||
      card.match(/<a\b[^>]*class\s*=\s*["'][^"']*\bnv-anime-thumb[^"']*["'][^>]*>/i);
    if (!anchor) continue;
    const href = attr(anchor[0], "href");
    const parsed = (() => { try { return new URL(href, BASE); } catch (_) { return null; } })();
    if (!parsed || parsed.origin !== BASE || !/^\/watch\/[a-z0-9._~-]+\/?$/i.test(parsed.pathname)) continue;
    const title = attr(anchor[0], "title") || stripTags(heading && heading[1] || "");
    if (!title) continue;
    results.push({ title, path: parsed.pathname.replace(/\/$/, "") });
  }
  const seen = new Set();
  return results.filter(item => {
    if (seen.has(item.path)) return false;
    seen.add(item.path);
    return true;
  });
}
export async function searchAniNeko(query, signal) {
  const value = String(query || "").trim().slice(0, 120);
  if (value.length < 2) return { provider: "AniNeko", results: [] };
  const controller = signal ? null : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort("AniNeko search timed out"), 7500) : null;
  try {
    const html = await fetchPage("/browser?keyword=" + encodeURIComponent(value), BASE + "/", signal || controller.signal);
    const results = parseSearch(html).map(item => ({
      id: 0, malId: null, title: item.title, path: "",
      provider: "AniNeko", providerId: item.path,
      score: titleScore(value, item.title, item.path)
    })).filter(item => item.score >= 45).sort((a, b) => b.score - a.score).slice(0, 12);
    return { provider: "AniNeko", results };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
function parseEpisodes(html) {
  const episodes = [];
  for (const match of String(html || "").matchAll(/<article\b[^>]*class\s*=\s*["'][^"']*\bnv-info-episode-item\b[^"']*["'][^>]*>([\s\S]*?)<\/article>/gi)) {
    const block = match[1];
    const anchor = block.match(/<a\b[^>]*class\s*=\s*["'][^"']*\bnv-info-episode-main\b[^"']*["'][^>]*>/i);
    if (!anchor) continue;
    const href = attr(anchor[0], "href");
    const parsed = (() => { try { return new URL(href, BASE); } catch (_) { return null; } })();
    if (!parsed || parsed.origin !== BASE || !/^\/watch\/[a-z0-9._~-]+\/ep-[0-9]+(?:\.[0-9]+)?\/?$/i.test(parsed.pathname)) continue;
    const numberMatch = parsed.pathname.match(/ep-([0-9]+(?:\.[0-9]+)?)/i);
    if (!numberMatch) continue;
    const number = Number(numberMatch[1]);
    if (!Number.isFinite(number) || number <= 0) continue;
    const strong = block.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/i);
    const span = block.match(/<span\b[^>]*>([\s\S]*?)<\/span>/i);
    const numberLabel = stripTags(strong?.[1] || "");
    const titleLabel = stripTags(span?.[1] || "");
    episodes.push({
      number, href: parsed.pathname,
      title: titleLabel ? (numberLabel ? numberLabel + " - " : "") + titleLabel : numberLabel || "Episode " + number
    });
  }
  const seen = new Set();
  return episodes.sort((a, b) => a.number - b.number).filter(item => {
    if (seen.has(item.number)) return false;
    seen.add(item.number);
    return true;
  });
}
function parseServerButtons(html) {
  const servers = [];
  for (const match of String(html || "").matchAll(/<button\b[^>]*class\s*=\s*["'][^"']*\bnv-server-btn\b[^"']*["'][^>]*>([\s\S]*?)<\/button>/gi)) {
    const tag = match[0].match(/<button\b[^>]*>/i)?.[0] || "";
    const rawUrl = attr(tag, "data-video");
    if (!rawUrl) continue;
    let url;
    try { url = new URL(rawUrl, BASE); } catch (_) { continue; }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    const label = stripTags(match[1]).replace(/\s+/g, " ").trim();
    const quality = /1080/i.test(label) ? "1080p" : (/720/i.test(label) ? "720p" : (/480/i.test(label) ? "480p" : (/360/i.test(label) ? "360p" : "auto")));
    servers.push({ url: url.toString(), server: label || "AniNeko server", quality });
  }
  return servers;
}
function extractDirectSources(html, referer, server, quality, audio) {
  const body = String(html || "").replace(/\\\//g, "/");
  const out = [];
  const patterns = [
    { re: /https?:\/\/[^"'\s<>\\]+?\/[^"'\s<>\\/]+\.m3u8(?:[?#][^"'\s<>\\]*)?/i, type: "hls" },
    { re: /https?:\/\/[^"'\s<>\\]+?\/[^"'\s<>\\/]+\.mp4(?:[?#][^"'\s<>\\]*)?/i, type: "mp4" }
  ];
  for (const pattern of patterns) {
    const match = body.match(pattern.re);
    if (!match) continue;
    const raw = decode(match[0]);
    try {
      const url = new URL(raw);
      if (url.protocol === "https:" || url.protocol === "http:") out.push({
        url: url.toString(), referer, server, quality, audio, type: pattern.type
      });
    } catch (_) {}
  }
  return out;
}
async function resolveEmbed(server, audio, signal) {
  const host = new URL(server.url).hostname;
  if (!allowedEmbedHost(host)) {
    // Provider page may expose a direct media URL; only approved embed hosts are fetched.
    if (/\.(m3u8|mp4)(?:$|[?#])/i.test(server.url)) {
      const type = /\.m3u8(?:$|[?#])/i.test(server.url) ? "hls" : "mp4";
      return [{ url: server.url, referer: BASE + "/", server: server.server, quality: server.quality, audio, type }];
    }
    throw new Error("Unapproved AniNeko embed host: " + host);
  }
  const html = await fetchPage(server.url, BASE + "/", signal, true);
  return extractDirectSources(html, server.url, server.server, server.quality, audio);
}
export async function resolveAniNeko({ title, providerId, ep, type = "sub" }) {
  const query = String(title || "").trim().slice(0, 160);
  const episode = Number(ep);
  const audio = type === "dub" ? "dub" : "sub";
  if (!query || !Number.isFinite(episode) || episode <= 0) throw new Error("An anime title and valid episode number are required");
  if (audio === "dub") return { provider: "AniNeko", found: true, available: false, reason: "dub_not_supported" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("AniNeko resolution timed out"), 10500);
  try {
    let path = String(providerId || "").trim();
    if (path && !/^\/watch\/[a-z0-9._~-]+\/?$/i.test(path)) throw new Error("Invalid AniNeko series ID");
    if (!path) {
      const found = await searchAniNeko(query, controller.signal);
      const ranked = found.results.slice().sort((a, b) => b.score - a.score);
      if (!ranked.length || ranked[0].score < 65 || (ranked[1] && ranked[0].score - ranked[1].score < 8)) {
        throw new Error("AniNeko could not find a confident series match");
      }
      path = ranked[0].providerId;
    }
    const seriesHtml = await fetchPage(path, BASE + "/", controller.signal);
    const selected = parseEpisodes(seriesHtml).find(item => item.number === episode);
    if (!selected) return { provider: "AniNeko", found: true, available: false, reason: "episode_not_found" };
    const episodeHtml = await fetchPage(selected.href, BASE + "/", controller.signal);
    const servers = parseServerButtons(episodeHtml);
    if (!servers.length) throw new Error("AniNeko episode has no recognized video servers");
    const outcomes = await Promise.all(servers.map(async server => {
      try { return await resolveEmbed(server, audio, controller.signal); }
      catch (error) { return { error: error?.message || "embed extraction failed", server: server.server }; }
    }));
    const sources = [], seen = new Set(), failures = [];
    for (const outcome of outcomes) {
      if (Array.isArray(outcome)) {
        outcome.forEach(source => {
          if (!seen.has(source.url)) { seen.add(source.url); sources.push(source); }
        });
      } else failures.push(outcome.server + ": " + outcome.error);
    }
    if (!sources.length) throw new Error("AniNeko could not extract a direct HLS/MP4 source" + (failures.length ? " · " + failures.join(" · ") : ""));
    const normalized = normalizeProviderSources(sources, { provider:"AniNeko", referer:BASE + "/" });
    if (!normalized.sources.length) {
      const reason = normalized.diagnostics.rejected.map(item => item.reason).join(", ");
      throw new Error("AniNeko sources failed shared validation" + (reason ? ": " + reason : ""));
    }
    const canonicalSources = normalized.sources.map((source, index) => ({
      ...source, provider:"AniNeko", audio:sources[index]?.audio || audio
    }));
    return { provider: "AniNeko", found: true, available: true, title: selected.title || query, episode, type: audio, sources:canonicalSources };
  } finally {
    clearTimeout(timer);
  }
}
