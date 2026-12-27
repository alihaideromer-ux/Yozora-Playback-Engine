export function isAllowedCustomPort(hostname, port) {
  const host = String(hostname || "").toLowerCase().replace(/\\.$/, "");
  const value = String(port || "");
  // AnimeGG uses a fixed two-hop Vidcache delivery path: vidcache.net:8161\n  // redirects to a numbered sN.vidcache.net host on port 8166.\n  if (host === "vidcache.net" && value === "8161") return true;
  if (/^s\\d+\\.vidcache\\.net$/.test(host) && value === "8166") return true;
  return false;
}\n\nexport function isAllowedHost(hostname, env) {
  const allowed = (env.ALLOWED_HOSTS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  // AnimeDunya serves its HLS media and subtitles from subdomains.
  if (host === "anime-dunya.com" || host.endsWith(".anime-dunya.com")) return true;
  // Xanime rotates media across xanivsrcN.org hosts. Trust only this exact
  // numbered hostname family; do not allow arbitrary suffixes or subdomains.
  if (/^xanivsrc\d+\.org$/.test(host)) return true;
  // AnimeGG pages and embeds are served from this provider domain.\n  // Vidcache media hosts are restricted to the exact host family above for custom ports.
  if (host === "animegg.org" || host.endsWith(".animegg.org")) return true;
  // MegaPlay media delivery may rotate among these associated CDN families.
  const megaplayMedia = ["kotocdn.site","mewstream.buzz","lostproject.club","voltara.click"];
  if (megaplayMedia.some(domain => host === domain || host.endsWith("." + domain))) return true;
  return allowed.some(domain => host === domain || host.endsWith("." + domain));
}
