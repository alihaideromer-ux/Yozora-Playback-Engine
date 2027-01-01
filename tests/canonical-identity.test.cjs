'use strict';
var assert=require('assert');
var registry=require('../src/identity/anizip-resolver.js');
var canonical=registry.normalizeCanonicalIdentity({
  id:21,malId:21,
  ids:{anilist_id:21,mal_id:21,anidb_id:23,kitsu_id:12,tmdb_id:1001,imdb_id:'tt0123456'},
  titles:{en:'One Piece',ja:'ワンピース',synonyms:['OP']},
  episodes:{'1':{title:'Romance Dawn'}},
  providerIds:{animegg:'series-abc'},
  provenance:{source:'AniZip'},resolvedAt:123
});
assert.strictEqual(canonical.schemaVersion,1);
assert.strictEqual(canonical.canonicalId,'anilist:21');
assert.strictEqual(canonical.ids.anidb_id,23);
assert.ok(canonical.aliases.indexOf('ワンピース')!==-1);
assert.ok(canonical.aliases.indexOf('OP')!==-1);
assert.strictEqual(canonical.episodes['1'].title,'Romance Dawn');
var selected={id:21,malId:21,title:'One Piece',path:'/one-piece',provider:'AnimeGG',providerId:'series-abc',providerIds:{animegg:'series-abc'},externalIds:canonical.ids,identity:{canonical:canonical}};
var mega=registry.projectProviderIdentity('MegaPlay',selected);
assert.strictEqual(mega.ready,true);
assert.deepStrictEqual(mega.missing,[]);
assert.strictEqual(mega.identity.anilistId,21);
assert.strictEqual(mega.identity.malId,21);
var dunya=registry.projectProviderIdentity('AnimeDunya',selected);
assert.strictEqual(dunya.ready,true);
assert.deepStrictEqual(dunya.supportedFields,['malId']);
var xanime=registry.projectProviderIdentity('Xanime',selected);
assert.strictEqual(xanime.identity.seriesPath,'/one-piece');
var animegg=registry.projectProviderIdentity('AnimeGG',selected);
assert.strictEqual(animegg.identity.providerId,'series-abc');
var sparse=registry.projectProviderIdentity('AnimeDunya',{id:21,title:'Sparse'});
assert.strictEqual(sparse.ready,false);
assert.deepStrictEqual(sparse.missing,['malId']);
assert.strictEqual(registry.projectProviderIdentity('UnknownProvider',selected).ready,true);
process.stdout.write('✓ Canonical identity normalizes cross-database IDs, aliases, episode metadata and provenance\n');
process.stdout.write('✓ Provider projections expose only declared provider identity fields and report missing requirements\n');
