import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedHost } from "../src/proxy-policy.mjs";

const env = { ALLOWED_HOSTS: "example.com,stream.animeparadise.moe" };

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

test("allows the explicit FlixCloud decoder/embed and Vidstream legacy hosts", () => {
  for (const host of ["flixcloud.cc", "player.flixcloud.cc", "enc-dec.app", "gogo-stream.com", "www.gogo-stream.com", "vidstreaming.io"]) {
    assert.equal(isAllowedHost(host, env), true, host + " should be allowed");
  }
  for (const host of ["fake-flixcloud.cc", "flixcloud.cc.evil.test", "enc-dec.app.evil.test", "gogo-stream.com.evil.test", "fake-vidstreaming.io"]) {
    assert.equal(isAllowedHost(host, env), false, host + " should be rejected");
  }
});

test("allows only the observed MegaVid API and signed MP4 CDN hosts", () => {
  for (const host of ["megavid.buzz", "cdn.anihoshi.tv"]) {
    assert.equal(isAllowedHost(host, env), true, host + " should be allowed");
  }
  for (const host of ["fake-megavid.buzz", "megavid.buzz.evil.test", "anihoshi.tv", "cdn.anihoshi.tv.evil.test"]) {
    assert.equal(isAllowedHost(host, env), false, host + " should be rejected");
  }
});
