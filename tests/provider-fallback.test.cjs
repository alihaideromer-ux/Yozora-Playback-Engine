'use strict';
const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '../src/yozora-stream.js'), 'utf8');
const context = { window: {}, URLSearchParams, setTimeout, clearTimeout, Date, Promise };
vm.runInNewContext(source, context);
const Stream = context.window.YozoraStreamOrchestrator;

async function testMegaPlayFallsBackToXanime() {
  const stream = new Stream({ workerBase: 'https://worker.example', storage: null });
  const attempts = [];
  stream.selected = { title: 'Known Test Title' };
  stream.resolveMegaPlay = async () => { attempts.push('MegaPlay'); throw new Error('mapping unavailable'); };
  stream.resolveMegaVid = async () => { attempts.push('MegaVid'); throw new Error('AniList identity unavailable'); };
  stream.resolveXanime = async () => { attempts.push('Xanime'); return { provider: 'Xanime', sources: [{ url: 'https://media.example/master.m3u8' }] }; };
  stream.resolveAnimeParadise = async () => { attempts.push('AnimeParadise'); throw new Error('should not be needed'); };

  const result = await stream.resolve();
  assert.strictEqual(result.provider, 'Xanime');
  assert.deepStrictEqual(attempts, ['MegaPlay', 'MegaVid', 'Xanime']);
}

async function testFullProviderFallbackOrder() {
  const stream = new Stream({ workerBase: 'https://worker.example', storage: null });
  const attempts = [];
  stream.selected = { title: 'Known Test Title' };
  stream.resolveMegaPlay = async () => { attempts.push('MegaPlay'); throw new Error('unavailable'); };
  stream.resolveMegaVid = async () => { attempts.push('MegaVid'); throw new Error('unavailable'); };
  stream.resolveXanime = async () => { attempts.push('Xanime'); throw new Error('unavailable'); };
  stream.resolveAnimeDunya = async () => { attempts.push('AnimeDunya'); throw new Error('unavailable'); };
  stream.resolveAnimeGG = async () => { attempts.push('AnimeGG'); throw new Error('unavailable'); };
  stream.resolveAniZone = async () => { attempts.push('AniZone'); throw new Error('unavailable'); };
  stream.resolveAnimeParadise = async () => { attempts.push('AnimeParadise'); return { provider: 'AnimeParadise', sources: [{ url: 'https://media.example/fallback.m3u8' }] }; };

  const result = await stream.resolve();
  assert.strictEqual(result.provider, 'AnimeParadise');
  assert.deepStrictEqual(attempts, ['MegaPlay', 'MegaVid', 'Xanime', 'AnimeDunya', 'AnimeGG', 'AniZone', 'AnimeParadise']);
}

(async () => {
  await testMegaPlayFallsBackToXanime();
  await testFullProviderFallbackOrder();
  process.stdout.write('Provider fallback order tests passed.\\n');
})().catch(error => {
  process.stderr.write(error.stack + '\\n');
  process.exitCode = 1;
});
