'use strict';
const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '../src/yozora-stream.js'), 'utf8');
const context = { window: {}, URLSearchParams, setTimeout, clearTimeout, Date, Promise };
vm.runInNewContext(source, context);
const Stream = context.window.YozoraStreamOrchestrator;


async function testMegaPlayUsesKitsuIdentityBeforeTitleLookup() {
  const requests = [];
  const stream = new Stream({
    workerBase: 'https://worker.example',
    storage: null,
    fetch: async url => {
      const parsed = new URL(url);
      requests.push(parsed);
      if (parsed.pathname === '/provider/anime-identity') {
        return { ok:true, status:200, text:async()=>JSON.stringify({provider:'Kitsu',results:[
          {id:16498,anilistId:16498,malId:16498,title:'Attack on Titan',score:100}
        ]}) };
      }
      if (parsed.pathname === '/provider/megaplay') {
        assert.strictEqual(parsed.searchParams.get('anilistId'),'16498');
        assert.strictEqual(parsed.searchParams.get('malId'),'16498');
        return { ok:true, status:200, text:async()=>JSON.stringify({provider:'MegaPlay',found:true,available:true,sources:[
          {url:'https://media.example/master.m3u8',type:'hls'}
        ]}) };
      }
      throw new Error('Unexpected request '+parsed.pathname);
    }
  });
  stream.selected = { title:'Attack on Titan' };
  const result = await stream.resolveMegaPlay(stream.sequence);
  assert.strictEqual(result.provider,'MegaPlay');
  assert.strictEqual(stream.selected.id,16498);
  assert.strictEqual(stream.selected.malId,16498);
  assert.deepStrictEqual(requests.map(url=>url.pathname),['/provider/anime-identity','/provider/megaplay']);
}

async function testMegaPlayFallsBackToXanime() {
  const stream = new Stream({ workerBase: 'https://worker.example', storage: null });
  const attempts = [];
  stream.selected = { title: 'Known Test Title' };
  stream.resolveMegaPlay = async () => { attempts.push('MegaPlay'); throw new Error('mapping unavailable'); };
  stream.resolveXanime = async () => { attempts.push('Xanime'); return { provider: 'Xanime', sources: [{ url: 'https://media.example/master.m3u8' }] }; };
  stream.resolveAnimeParadise = async () => { attempts.push('AnimeParadise'); throw new Error('should not be needed'); };

  const result = await stream.resolve();
  assert.strictEqual(result.provider, 'Xanime');
  assert.deepStrictEqual(attempts, ['MegaPlay', 'Xanime']);
}

async function testFullProviderFallbackOrder() {
  const stream = new Stream({ workerBase: 'https://worker.example', storage: null });
  const attempts = [];
  stream.selected = { title: 'Known Test Title' };
  stream.resolveMegaPlay = async () => { attempts.push('MegaPlay'); throw new Error('unavailable'); };
  stream.resolveXanime = async () => { attempts.push('Xanime'); throw new Error('unavailable'); };
  stream.resolveAnimeDunya = async () => { attempts.push('AnimeDunya'); throw new Error('unavailable'); };
  stream.resolveAnimeGG = async () => { attempts.push('AnimeGG'); throw new Error('unavailable'); };
  stream.resolveAniZone = async () => { attempts.push('AniZone'); throw new Error('unavailable'); };
  stream.resolveAnimeParadise = async () => { attempts.push('AnimeParadise'); return { provider: 'AnimeParadise', sources: [{ url: 'https://media.example/fallback.m3u8' }] }; };

  const result = await stream.resolve();
  assert.strictEqual(result.provider, 'AnimeParadise');
  assert.deepStrictEqual(attempts, ['MegaPlay', 'Xanime', 'AnimeDunya', 'AnimeGG', 'AniZone', 'AnimeParadise']);
}

(async () => {
  await testMegaPlayUsesKitsuIdentityBeforeTitleLookup();
  await testMegaPlayFallsBackToXanime();
  await testFullProviderFallbackOrder();
  process.stdout.write('Provider fallback order tests passed.\\n');
})().catch(error => {
  process.stderr.write(error.stack + '\\n');
  process.exitCode = 1;
});
