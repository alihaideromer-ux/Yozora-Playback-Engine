export function isAllowedCustomPort(hostname, port) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  const value = String(port || "");
  if (host === "vidcache.net" && value === "8161") return true;
  if (/^s\d+\.vidcache\.net$/.test(host) && value === "8166") return true;
  return false;
}
export function isAllowedHost(hostname, env) {
  const allowed = (env.ALLOWED_HOSTS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  if (host === "flixcloud.cc" || host.endsWith(".flixcloud.cc") || host === "enc-dec.app") return true;
  if (host === "gogo-stream.com" || host.endsWith(".gogo-stream.com") || host === "vidstreaming.io" || host.endsWith(".vidstreaming.io")) return true;
  if (host === "anime-dunya.com" || host.endsWith(".anime-dunya.com")) return true;
  if (host === "megavid.buzz") return true;
  if (host === "cdn.anihoshi.tv") return true;
  if (/^xanivsrc\d+\.org$/.test(host)) return true;
  if (host === "animegg.org" || host.endsWith(".animegg.org")) return true;
  const megaplayMedia = ["kotocdn.site","mewstream.buzz","lostproject.club","voltara.click"];
  if (megaplayMedia.some(domain => host === domain || host.endsWith("." + domain))) return true;
  if (host === "vidcache.net" || /^s\d+\.vidcache\.net$/.test(host)) return true;
  return allowed.some(domain => host === domain || host.endsWith("." + domain));
}
