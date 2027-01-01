import { normalizeProviderSources } from "./source-normalizer.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

function checkedEmbed(raw) {
  let url;
  try { url = new URL(String(raw || "")); } catch (_) { throw new Error("A valid Vidstream embed URL is required."); }
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Vidstream embed must be a credential-free HTTPS URL.");
  const host = url.hostname.toLowerCase();
  if (!(host === "gogo-stream.com" || host.endsWith(".gogo-stream.com") || host === "vidstreaming.io" || host.endsWith(".vidstreaming.io"))) {
    throw new Error("Embed URL is not a supported Vidstream/Vidstreaming host.");
  }
  return url;
}

function hiddenValue(html, id) {
  const escaped = id.replace(/[.*+?^\u0024{}()|[\\]\\\\]/g, "\\\\$&");
  const pattern = new RegExp('<input\\b(?=[^>]*\\bid=["\\']' + escaped + '["\\'])(?=[^>]*\\bvalue=["\\']([^"\\']*)["\\'])[^>]*>', "i");
  const match = String(html).match(pattern);
  return match ? match[1] : "";
}

export async function resolveVidstream({ embedUrl } = {}, deps = {}) {
  const fetchImpl = deps.fetch || fetch;
  const embed = checkedEmbed(embedUrl);
  const headers = { "User-Agent": UA, "Accept": "text/html", "Referer": embed.origin + "/" };
  const page = await fetchImpl(embed.href, { headers, redirect: "follow" });
  if (!page.ok) throw Object.assign(new Error("Vidstream embed request failed (HTTP " + page.status + ")."), { status: page.status, stage: "embed_page" });
  const html = await page.text();
  const id = hiddenValue(html, "id");
  const title = hiddenValue(html, "title");
  const typesub = hiddenValue(html, "typesub") || "SUB";
  if (!id || !title) throw new Error("Vidstream embed is missing its legacy AJAX id/title fields; the encrypted-player variant needs a separate adapter.");

  const ajax = new URL("/ajax.php", embed.origin);
  ajax.searchParams.set("id", id);
  ajax.searchParams.set("title", title);
  ajax.searchParams.set("typesub", typesub);
  const response = await fetchImpl(ajax.href, {
    headers: { "User-Agent": UA, "Accept": "application/json, text/javascript, */*; q=0.01", "Referer": embed.href, "X-Requested-With": "XMLHttpRequest" }
  });
  if (!response.ok) throw Object.assign(new Error("Vidstream AJAX source request failed (HTTP " + response.status + ")."), { status: response.status, stage: "source_ajax" });
  const payload = await response.json();
  const candidates = [];
  for (const [key, label] of [["source", "Vidstream"], ["source_bk", "Vidstream Backup"]]) {
    const list = Array.isArray(payload?.[key]) ? payload[key] : [];
    for (const item of list.slice(0, 8)) {
      if (typeof item?.file === "string") candidates.push({
        url: item.file,
        type: /\.m3u8(?:$|[?#])/i.test(item.file) ? "hls" : (/\.mp4(?:$|[?#])/i.test(item.file) ? "mp4" : ""),
        quality: item.label || "auto",
        server: label,
        referer: embed.href
      });
    }
  }
  const normalized = normalizeProviderSources(candidates, { provider: "Vidstream", referer: embed.href });
  if (!normalized.sources.length) throw new Error("Vidstream returned no supported HLS or MP4 sources.");
  return {
    provider: "Vidstream",
    found: true,
    sources: normalized.sources,
    subtitles: [],
    diagnostics: { stage: "resolved", sourceCount: normalized.sources.length, rejectedCount: normalized.diagnostics.rejectedCount, variant: "legacy-ajax" }
  };
}
