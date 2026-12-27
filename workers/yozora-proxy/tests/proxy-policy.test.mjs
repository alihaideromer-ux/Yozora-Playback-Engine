import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedHost } from "../src/proxy-policy.mjs";

const env = { ALLOWED_HOSTS: "example.com,stream.animeparadise.moe,anixo.buzz,media2.anix.re" };

test("allows exact numbered Xanime CDN hosts without manual entries", () => {
  for (const host of ["xanivsrc1.org", "xanivsrc6.org", "xanivsrc27.org"]) {
    assert.equal(isAllowedHost(host, env), true, host + " should be allowed");
  }
});

test("does not broaden Xanime CDN trust to lookalike or suffix hosts", () => {
  for (const host of ["xanivsrc.org", "xanivsrc6.com", "xanivsrc6.org.evil.test", "fake-xanivsrc6.org", "xanivsrc6.org.evil"]) {
    assert.equal(isAllowedHost(host, env), false, host + " should be rejected");
  }
});

test("preserves explicitly configured provider hosts and subdomains", () => {
  assert.equal(isAllowedHost("example.com", env), true);
  assert.equal(isAllowedHost("cdn.example.com", env), true);
  assert.equal(isAllowedHost("stream.animeparadise.moe", env), true);
});

test("allows only the exact DramaHot HLS hostname", () => {\n  assert.equal(isAllowedHost("hls.dramahot.top", env), true);\n  for (const host of ["cdn.hls.dramahot.top", "dramahot.top", "hls.dramahot.top.evil.test", "fake-hls.dramahot.top"]) {\n    assert.equal(isAllowedHost(host, env), false, host + " should be rejected");\n  }\n});\n\ntest("allows only the exact Anixo playlist host", () => {
  assert.equal(isAllowedHost("anixo.buzz", env), true);
  assert.equal(isAllowedHost("media2.anix.re", env), true);
  for (const host of ["cdn.anixo.buzz", "api.anixo.buzz", "anixo.buzz.evil.test", "fake-anixo.buzz", "cdn.media2.anix.re", "media2.anix.re.evil.test"]) {
    assert.equal(isAllowedHost(host, env), false, host + " should be rejected");
  }
});

console.log("Proxy host policy tests passed: numbered Xanime CDN family, lookalike rejection, and configured hosts.");

test("allows documented MegaPlay media CDN families and subdomains", () => {
  for (const host of ["kotocdn.site","megap.kotocdn.site","mewstream.buzz","cdn.mewstream.buzz","lostproject.club","voltara.click"]) {
    assert.equal(isAllowedHost(host, env), true, host + " should be allowed");
  }
});
test("rejects lookalike MegaPlay CDN hostnames", () => {
  for (const host of ["evil-kotocdn.site","kotocdn.site.evil.test","notmewstream.buzz"]) {
    assert.equal(isAllowedHost(host, env), false, host + " should be rejected");
  }
});

test("allows AnimeDunya media hosts and their subdomains only", () => {
  for (const host of ["anime-dunya.com", "fs2c.anime-dunya.com", "cdn.anime-dunya.com"]) {
    assert.equal(isAllowedHost(host, env), true, host + " should be allowed");
  }
  for (const host of ["anime-dunya.com.evil.test", "fake-anime-dunya.com"]) {
    assert.equal(isAllowedHost(host, env), false, host + " should be rejected");
  }
});


test("allows only AnimeGG Vidcache custom-port delivery endpoints", async () => {
  const { isAllowedCustomPort } = await import("../src/proxy-policy.mjs");
  assert.equal(isAllowedCustomPort("vidcache.net", "8161"), true);
  assert.equal(isAllowedCustomPort("s113.vidcache.net", "8166"), true);
  assert.equal(isAllowedCustomPort("s2.vidcache.net", "8166"), true);
  assert.equal(isAllowedCustomPort("vidcache.net", "8166"), false);
  assert.equal(isAllowedCustomPort("s113.vidcache.net", "8161"), false);
  assert.equal(isAllowedCustomPort("evil-s113.vidcache.net", "8166"), false);
  assert.equal(isAllowedCustomPort("s113.vidcache.net.evil.test", "8166"), false);
  assert.equal(isAllowedCustomPort("example.com", "8161"), false);
});
