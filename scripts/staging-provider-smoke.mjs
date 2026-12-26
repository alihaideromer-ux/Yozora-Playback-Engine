'use strict';

import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const base = String(process.env.YOZORA_WORKER_BASE || '').replace(/\/+$/, '');
const title = String(process.env.YOZORA_STAGING_TEST_TITLE || 'Code Geass: Akito the Exiled').trim();
const episode = String(process.env.YOZORA_STAGING_TEST_EPISODE || '1').trim();
const timeoutMs = 45000;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function get(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  assert(base, 'Set YOZORA_WORKER_BASE to the dedicated staging Worker URL.');
  assert(title, 'Set YOZORA_STAGING_TEST_TITLE to a title known to be available on MegaPlay.');
  assert(/^\d+$/.test(episode) && Number(episode) > 0, 'MegaPlay test episode must be a positive integer.');
  const parsed = new URL(base);
  assert(parsed.protocol === 'https:', 'The staging Worker URL must use HTTPS.');

  console.log('Yozora staging provider compatibility test');
  console.log('Worker:', base);

  const source = await readFile(new URL('../src/yozora-stream.js', import.meta.url), 'utf8');
  const context = {
    window: {},
    URLSearchParams,
    encodeURIComponent,
    fetch: (...args) => fetch(...args),
    AbortController,
    setTimeout,
    clearTimeout
  };
  runInNewContext(source, context);
  const Stream = context.window.YozoraStreamOrchestrator;
  assert(typeof Stream === 'function', 'Candidate Stream Orchestrator did not load.');

  const stream = new Stream({
    workerBase: base,
    fetch: (...args) => fetch(...args),
    restoreSession: false,
    storage: null,
    onLog: message => console.log('[search]', message)
  });
  const outcomes = [];

  try {
    const japanese = await stream.search('進撃の巨人');
    assert(
      japanese.results.some(item => Number(item.id) === 16498 ||
        (Array.isArray(item.aliases) && item.aliases.includes('進撃の巨人'))),
      'Japanese native-title search did not return Attack on Titan / 進撃の巨人.'
    );
    console.log('PASS candidate SDK Japanese native-title search');
    outcomes.push({ name: 'Japanese native-title search', passed: true });
  } catch (error) {
    console.error('FAIL Japanese native-title search:', error && error.message || error);
    outcomes.push({ name: 'Japanese native-title search', passed: false });
  }

  try {
    const params = new URLSearchParams({ title, ep: episode, type: 'sub' });
    const megaResponse = await get(base + '/provider/megaplay?' + params.toString());
    assert(megaResponse.ok, 'Title-only MegaPlay route returned HTTP ' + megaResponse.status);
    const mega = await megaResponse.json();
    assert(mega.provider === 'MegaPlay', 'MegaPlay route returned an unexpected provider payload.');
    assert(mega.found === true && mega.available === true &&
      Array.isArray(mega.sources) && mega.sources.length > 0,
      'Title-only MegaPlay lookup did not resolve a playable source: ' +
        (mega.message || mega.reason || JSON.stringify(mega).slice(0, 500)));
    const sourceUrl = new URL(mega.sources[0].url);
    assert(sourceUrl.protocol === 'http:' || sourceUrl.protocol === 'https:', 'MegaPlay returned a non-HTTP source URL.');
    console.log('PASS MegaPlay title-only direct lookup · ' + title + ' · episode ' + episode);
    outcomes.push({ name: 'MegaPlay title-only direct lookup', passed: true });
  } catch (error) {
    console.error('FAIL MegaPlay title-only direct lookup:', error && error.message || error);
    outcomes.push({ name: 'MegaPlay title-only direct lookup', passed: false });
  }

  console.log('\nStaging provider test summary:');
  for (const outcome of outcomes) {
    console.log((outcome.passed ? 'PASS ' : 'FAIL ') + outcome.name);
  }
  if (outcomes.every(outcome => outcome.passed)) {
    console.log('ALL STAGING PROVIDER CHECKS PASSED');
  } else {
    throw new Error(outcomes.filter(outcome => !outcome.passed).length +
      ' of ' + outcomes.length + ' staging provider checks failed.');
  }
}

main().catch(error => {
  console.error('STAGING PROVIDER TEST FAILED:', error && error.stack || error);
  process.exitCode = 1;
});
