'use strict';
var assert=require('assert');
var registry=require('../src/identity/anizip-resolver.js');
var canonical=registry.normalizeCanonicalIdentity({
  id:21,malId:21,
  ids:{anilist_id:21,mal_id:21,anidb_id:23,kitsu_id:12,tmdb_id:1001,imdb_id:'tt0123456'},
  titles:{en:'One Piece',ja:'ワンピース',synonyms:['OP']},
  episodes:{'1':{title:'Romance Dawn'}},
  providerIds:{animegg:'series-abc',anizone:'zone-123',animeparadise:'paradise-123'},
  provenance:{source:'AniZip'},resolvedAt:123
});
assert.strictEqual(canonical.schemaVersion,1);
assert.strictEqual(canonical.canonicalId,'anilist:21');
assert.strictEqual(canonical.ids.anidb_id,23);
assert.ok(canonical.aliases.indexOf('ワンピース')!==-1);
assert.ok(canonical.aliases.indexOf('OP')!==-1);
assert.strictEqual(canonical.episodes['1'].title,'Romance Dawn');
var selected={id:21,malId:21,title:'One Piece',path:'/one-piece',provider:'AnimeGG',providerId:'series-abc',providerIds:{animegg:'series-abc',anizone:'zone-123',animeparadise:'paradise-123'},externalIds:canonical.ids,identity:{canonical:canonical}};

var mega=registry.projectProviderIdentity('MegaPlay',selected);
assert.strictEqual(mega.ready,true);
assert.deepStrictEqual(mega.missing,[]);
assert.strictEqual(mega.identity.anilistId,21);
assert.strictEqual(mega.identity.malId,21);
assert.deepStrictEqual(mega.supportedFields,['anilistId','malId','title']);

var xanime=registry.projectProviderIdentity('Xanime',selected);
assert.strictEqual(xanime.ready,true);
assert.deepStrictEqual(xanime.missing,[]);
assert.strictEqual(xanime.identity.anilistId,21);
assert.strictEqual(xanime.identity.title,'One Piece');
assert.strictEqual(xanime.identity.seriesPath,'/one-piece');

var dunya=registry.projectProviderIdentity('AnimeDunya',selected);
assert.strictEqual(dunya.ready,true);
assert.deepStrictEqual(dunya.supportedFields,['malId']);
assert.strictEqual(dunya.identity.malId,21);

var animegg=registry.projectProviderIdentity('AnimeGG',selected);
assert.strictEqual(animegg.ready,true);
assert.strictEqual(animegg.identity.providerId,'series-abc');
assert.deepStrictEqual(animegg.supportedFields,['title','providerId']);

var anizone=registry.projectProviderIdentity('AniZone',selected);
assert.strictEqual(anizone.ready,true);
assert.strictEqual(anizone.identity.providerId,'zone-123');
assert.deepStrictEqual(anizone.supportedFields,['anilistId','title','providerId']);

var paradise=registry.projectProviderIdentity('AnimeParadise',selected);
assert.strictEqual(paradise.ready,true);
assert.strictEqual(paradise.identity.providerId,'paradise-123');
assert.deepStrictEqual(paradise.supportedFields,['title','providerId']);

var sparseDunya=registry.projectProviderIdentity('AnimeDunya',{id:21,title:'Sparse'});
assert.strictEqual(sparseDunya.ready,false);
assert.deepStrictEqual(sparseDunya.missing,['malId']);
var sparseXanime=registry.projectProviderIdentity('Xanime',{malId:21,title:'Sparse'});
assert.strictEqual(sparseXanime.ready,false);
assert.deepStrictEqual(sparseXanime.missing,['anilistId']);
assert.strictEqual(registry.projectProviderIdentity('UnknownProvider',selected).ready,true);

process.stdout.write('✓ Canonical identity normalizes cross-database IDs, aliases, episode metadata and provenance\\n');
process.stdout.write('✓ All six provider projections expose their declared identity contracts and report missing required fields\\n');
