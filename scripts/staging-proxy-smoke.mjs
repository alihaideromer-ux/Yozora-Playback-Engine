'use strict';

const base = String(process.env.YOZORA_WORKER_BASE || '').replace(/\\/+$/, '');
const timeoutMs = 20000;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function get(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function proxyUrl(source) {
  const url = new URL('/proxy/stream', base);
  url.searchParams.set('url', source);
  return url.toString();
}

function firstMediaLine(text) {
  return text.split(/\\r?\\n/).map(line => line.trim())
    .find(line => line && !line.startsWith('#')) || '';
}

async function main() {
  assert(base, 'Set YOZORA_WORKER_BASE to a dedicated staging Worker URL before running this test.');
  const parsed = new URL(base);
  assert(parsed.protocol === 'https:', 'The staging Worker URL must use HTTPS.');
  console.log('Yozora staging proxy smoke test');
  console.log('Worker:', base);

  const healthResponse = await get(base + '/health');
  assert(healthResponse.ok, 'Health endpoint returned HTTP ' + healthResponse.status);
  const health = await healthResponse.json();
  assert(health.status === 'ok', 'Health endpoint did not report status=ok');
  console.log('PASS health endpoint');

  const sample = 'https://test-streams.mux.dev/test_001/stream.m3u8';
  const masterResponse = await get(proxyUrl(sample));
  assert(masterResponse.ok, 'Mux playlist request returned HTTP ' + masterResponse.status);
  const masterText = await masterResponse.text();
  assert(masterText.startsWith('#EXTM3U'), 'Proxy response is not an HLS playlist');
  console.log('PASS proxied HLS playlist');

  let mediaText = masterText;
  let mediaResponse = masterResponse;
  if (masterText.includes('#EXT-X-STREAM-INF')) {
    const childPath = firstMediaLine(masterText);
    assert(childPath, 'Master playlist did not contain a child playlist URI');
    mediaResponse = await get(new URL(childPath, masterResponse.url).toString());
    assert(mediaResponse.ok, 'Child playlist returned HTTP ' + mediaResponse.status);
    mediaText = await mediaResponse.text();
    assert(mediaText.startsWith('#EXTM3U'), 'Child response is not an HLS playlist');
    console.log('PASS proxied child playlist');
  }

  const segmentPath = firstMediaLine(mediaText);
  assert(segmentPath, 'Media playlist did not contain a segment URI');
  const segmentUrl = new URL(segmentPath, mediaResponse.url).toString();
  const segmentResponse = await get(segmentUrl, { headers: { Range: 'bytes=0-1023' } });
  assert(segmentResponse.status === 206, 'Range request must return HTTP 206, received ' + segmentResponse.status);
  const bytes = await segmentResponse.arrayBuffer();
  assert(bytes.byteLength === 1024, 'Range request must return 1,024 bytes, received ' + bytes.byteLength);
  console.log('PASS proxied media segment (206, 1,024 bytes)');
  console.log('ALL STAGING PROXY SMOKE CHECKS PASSED');
}

main().catch(error => {
  console.error('STAGING PROXY SMOKE TEST FAILED:', error && error.stack || error);
  process.exitCode = 1;
});
