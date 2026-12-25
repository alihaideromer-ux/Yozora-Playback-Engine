'use strict';

let base = process.env.YOZORA_WORKER_BASE || 'https://yozora-hls-proxy-staging.alihaideromer.workers.dev';
while (base.endsWith('/')) base = base.slice(0, -1);
const timeoutMs = 20000;

async function get(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function proxyUrl(source) {
  const url = new URL('/proxy/stream', base);
  url.searchParams.set('url', source);
  return url.toString();
}

function firstMediaLine(text) {
  return text.split(/\r?\n/).map(line => line.trim()).find(line => line && !line.startsWith('#')) || '';
}

async function main() {
  console.log('Yozora staging proxy smoke test');
  console.log('Worker:', base);

  const healthResponse = await get(base + '/health');
  assert(healthResponse.ok, 'Health endpoint returned HTTP ' + healthResponse.status);
  const health = await healthResponse.json();
  assert(health.status === 'ok', 'Health endpoint did not report status=ok');
  console.log('PASS health endpoint');

  for (const host of ['fetch.nexabloom.top', 'hls.krussdomi.com']) {
    const source = host === 'fetch.nexabloom.top'
      ? 'https://fetch.nexabloom.top/anime/aabb29c2158c804b224ffa70bce9d99c/2050ed33b94343ae7b3211f2c7b7b350/master.m3u8'
      : 'https://hls.krussdomi.com/manifest/6ac915db402141b0cbbdc619/master.m3u8';
    const inspect = new URL('/proxy/inspect', base);
    inspect.searchParams.set('url', source);
    const response = await get(inspect);
    assert(response.ok, host + ' inspect returned HTTP ' + response.status);
    const result = await response.json();
    assert(result.allowed === true && result.valid === true, host + ' is not accepted: ' + (result.reason || JSON.stringify(result)));
    console.log('PASS allowlist:', host);
  }

  const sample = 'https://test-streams.mux.dev/test_001/stream.m3u8';
  const masterResponse = await get(proxyUrl(sample));
  assert(masterResponse.ok, 'Mux playlist request returned HTTP ' + masterResponse.status);
  const masterText = await masterResponse.text();
  assert(masterText.startsWith('#EXTM3U'), 'Mux response is not an HLS playlist');
  console.log('PASS proxied HLS playlist');

  let mediaText = masterText;
  let mediaResponse = masterResponse;
  if (masterText.includes('#EXT-X-STREAM-INF')) {
    const childPath = firstMediaLine(masterText);
    assert(childPath, 'Master playlist did not contain a child playlist URI');
    const childUrl = new URL(childPath, masterResponse.url).toString();
    mediaResponse = await get(childUrl);
    assert(mediaResponse.ok, 'Child playlist returned HTTP ' + mediaResponse.status);
    mediaText = await mediaResponse.text();
    assert(mediaText.startsWith('#EXTM3U'), 'Child response is not an HLS playlist');
    console.log('PASS proxied child playlist');
  } else {
    console.log('INFO sample is a media playlist; child-variant check skipped');
  }

  const segmentPath = firstMediaLine(mediaText);
  assert(segmentPath, 'Media playlist did not contain a segment URI');
  const segmentUrl = new URL(segmentPath, mediaResponse.url).toString();
  const segmentResponse = await get(segmentUrl, { headers: { Range: 'bytes=0-1023' } });
  assert(segmentResponse.ok || segmentResponse.status === 206, 'Segment request returned HTTP ' + segmentResponse.status);
  const segmentBytes = await segmentResponse.arrayBuffer();
  assert(segmentBytes.byteLength > 0, 'Segment response was empty');
  console.log('PASS proxied media segment (' + segmentResponse.status + ', ' + segmentBytes.byteLength + ' bytes)');
  console.log('ALL STAGING PROXY SMOKE CHECKS PASSED');
}

main().catch(error => {
  console.error('STAGING PROXY SMOKE TEST FAILED:', error && error.stack || error);
  process.exitCode = 1;
});
