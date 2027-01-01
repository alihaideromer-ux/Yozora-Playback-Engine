import { normalizeProviderSources } from "./source-normalizer.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
const DECODER = "https://enc-dec.app/api";

function checkedUrl(raw, allowedHosts) {
  let url;
  try { url = new URL(String(raw || "")); } catch (_) { throw new Error("A valid provider embed URL is required."); }
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Provider embed must be a credential-free HTTPS URL.");
  const host = url.hostname.toLowerCase();
  if (!allowedHosts.some(domain => host === domain || host.endsWith("." + domain))) throw new Error("Embed URL is not a supported FlixCloud host.");
  return url;
}

function jsObjectToJson(raw) {
  return String(raw)
    .replace(/([{,]\\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\\s*:/g, '$1"$2":')
    .replace(/'([^'\\\\]*(?:\\\\.[^'\\\\]*)*)'/g, (_, value) => JSON.stringify(value))
    .replace(/,(\\s*[}\\]])/g, "$1");
}

function parseInlineData(html) {
  const match = String(html).match(/type:\\s*["']data["'],\\s*data:\\s*(\\{[\\s\\S]*?\\})\\s*,\\s*uses:/);
  if (!match) throw new Error("FlixCloud inline stream payload was not found.");
  try { return JSON.parse(jsObjectToJson(match[1])); }
  catch (_) { throw new Error("FlixCloud inline stream payload could not be parsed."); }
}

function chapter(html, name) {
  const escaped = name.replace(/[.*+?^\u0024{}()|[\\]\\\\]/g, "\\\\$&");
  const match = String(html).match(new RegExp(escaped + "_chapter\\s*:\\s*\\{\\s*start\\s*:\\s*(\\d+)\\s*,\\s*end\\s*:\\s*(\\d+)", "i"));
  if (!match) return null;
  const start = Number(match[1]), end = Number(match[2]);
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start ? { start, end } : null;
}

async function requestJson(fetchImpl, url, options, stage) {
  const response = await fetchImpl(url, options);
  if (!response.ok) throw Object.assign(new Error("FlixCloud " + stage + " failed (HTTP " + response.status + ")."), { status: response.status, stage });
  const data = await response.json();
  if (!data || typeof data !== "object") throw new Error("FlixCloud " + stage + " returned invalid JSON.");
  return data;
}

export async function resolveFlixCloud({ embedUrl, referer = "" } = {}, deps = {}) {
  const fetchImpl = deps.fetch || fetch;
  const embed = checkedUrl(embedUrl, ["flixcloud.cc"]);
  const headers = { "User-Agent": UA, "Accept": "text/html", "Referer": referer || embed.origin + "/" };
  const page = await fetchImpl(embed.href, { headers, redirect: "follow" });
  if (!page.ok) throw Object.assign(new Error("FlixCloud embed request failed (HTTP " + page.status + ")."), { status: page.status, stage: "embed_page" });
  const html = await page.text();
  const data = parseInlineData(html);
  const rawSubs = Array.isArray(data.subtitles) ? data.subtitles : [];
  const payloadData = { ...data };
  delete payloadData.subtitles;

  const tokenData = await requestJson(fetchImpl, DECODER + "/dec-flixcloud?type=token", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ data: payloadData })
  }, "token exchange");
  if (Number(tokenData.status) !== 200 || !tokenData.result?.token || !tokenData.result?.context) {
    throw new Error("FlixCloud token exchange did not return a usable token/context.");
  }

  const apiOrigin = embed.origin;
  const streamUrl = apiOrigin + "/api/m3u8/" + encodeURIComponent(String(tokenData.result.token));
  const streamResponse = await requestJson(fetchImpl, streamUrl, {
    headers: { "User-Agent": UA, "Referer": embed.href }
  }, "stream request");

  const decoded = await requestJson(fetchImpl, DECODER + "/dec-flixcloud?type=stream", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ data: { context: tokenData.result.context, stream_response: streamResponse } })
  }, "stream decryption");
  const encryptedUrl = decoded.result?.stream;
  const payload = decoded.result?.context?.w_payload;
  if (Number(decoded.status) !== 200 || !encryptedUrl || !payload) throw new Error("FlixCloud stream decryption returned incomplete data.");

  const parsedUrl = DECODER + "/parse-flixcloud?url=" + encodeURIComponent(encryptedUrl) + "&w_payload=" + encodeURIComponent(payload);
  const subtitles = rawSubs.slice(0, 12).map(item => ({
    url: item?.url,
    label: item?.language || item?.lang || "Subtitles",
    lang: item?.language || item?.lang || ""
  })).filter(item => typeof item.url === "string" && /^https:\/\//i.test(item.url));
  const normalized = normalizeProviderSources([{ url: parsedUrl, type: "hls", isM3U8: true, quality: "auto", server: "FlixCloud", subtitles }], { provider: "FlixCloud", referer: embed.origin + "/" });
  if (!normalized.sources.length) throw new Error("FlixCloud source did not pass source validation.");

  return {
    provider: "FlixCloud",
    found: true,
    sources: normalized.sources,
    subtitles: normalized.sources[0].subtitles,
    intro: chapter(html, "intro"),
    outro: chapter(html, "outro"),
    diagnostics: { stage: "resolved", decoder: "enc-dec.app", decoderDependency: true, sourceCount: normalized.sources.length }
  };
}
