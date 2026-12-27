export function isAllowedCustomPort(hostname, port) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  const value = String(port || "");
  // AnimeGG's Vidcache redirect chain uses these two exact host/port pairs.
  if (host === "vidcache.net" && value === "8161") return true;
  if (/^s\d+\.vidcache\.net$/.test(host) && value === "8166") return true;
  return false;
}

export function isAllowedHost(hostname, env) {
  const allowed = (env.ALLOWED_HOSTS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  // AnimeDunya serves its HLS media and subtitles from subdomains.
  if (host === "anime-dunya.com" || host.endsWith(".anime-dunya.com")) return true;
  // Xanime rotates media across xanivsrcN.org hosts. Trust only this exact
  // numbered hostname family; do not allow arbitrary suffixes or subdomains.
  if (/^xanivsrc\d+\.org$/.test(host)) return true;
  // AnimeGG pages and embeds are served from this provider domain.
  if (host === "animegg.org" || host.endsWith(".animegg.org")) return true;
  // MegaPlay media delivery may rotate among these associated CDN families.
  const megaplayMedia = ["kotocdn.site","mewstream.buzz","lostproject.club","voltara.click"];
  if (megaplayMedia.some(domain => host === domain || host.endsWith("." + domain))) return true;
  // Vidcache hosts are trusted only as part of the exact custom-port rule above.
  if (host === "vidcache.net" || /^s\d+\.vidcache\.net$/.test(host)) return true;
  // DramaHot currently serves HLS manifests and segments from this exact host.
  if (host === "hls.dramahot.top") return true;
  // Anixo playlist and segment hosts are exact-only, not trusted subdomain families.
  const exactOnlyHosts = new Set(["anixo.buzz", "media2.anix.re"]);
  return allowed.some(domain => host === domain || (!exactOnlyHosts.has(domain) && host.endsWith("." + domain)));
}
