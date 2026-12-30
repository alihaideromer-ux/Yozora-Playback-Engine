'use strict';
var assert=require('assert');
var fs=require('fs');
var crypto=require('crypto');
var Contracts=require('../src/stx-contracts');
var Inspector=require('../preview/playlist-inspector');

var raw=fs.readFileSync(__dirname+'/stx-sample-master.m3u8');
var originalDigest=crypto.createHash('sha256').update(raw).digest('hex');
var body=raw.toString('utf8');
var baseUrl='https://stream.example.test/title/master.m3u8';
var parsed=Inspector.parse(body,baseUrl);

assert.strictEqual(parsed.kind,'master');
assert.strictEqual(parsed.variants.length,2);
assert.strictEqual(parsed.renditions.length,1);
assert.strictEqual(parsed.variants[0].height,720);
assert.strictEqual(parsed.variants[1].height,480);
assert.strictEqual(parsed.renditions[0].language,'en');

var workspace=Contracts.createRecord('workspace',{
 title:'STX synthetic fixture',
 status:'active',
 primaryPlaylistId:'',
 playlistIds:[],
 providerIds:[],
 sourceIds:[],
 lastActivityAt:new Date().toISOString()
});
var provider=Contracts.createRecord('provider',{
 stableKey:'fixture-provider',
 displayName:'Fixture Provider',
 adapter:{id:'fixture',version:'1.0.0'},
 declaredCapabilities:['hls-master-playlist'],
 status:'experimental'
});
var source=Contracts.createRecord('source',{
 workspaceId:workspace.id,
 providerId:provider.id,
 mediaType:'hls',
 deliveryMode:'direct',
 location:Contracts.redactLocation(baseUrl),
 observedAt:new Date().toISOString(),
 status:'resolved'
});
var playlist=Contracts.createRecord('playlist',{
 workspaceId:workspace.id,
 providerId:provider.id,
 sourceId:source.id,
 format:'hls',
 role:'master',
 canonicalFingerprint:originalDigest,
 lifecycle:'analyzed',
 resourceIds:[]
});
workspace.data.primaryPlaylistId=playlist.id;
workspace.data.playlistIds.push(playlist.id);
workspace.data.providerIds.push(provider.id);
workspace.data.sourceIds.push(source.id);
source.data.playlistId=playlist.id;

var resources=parsed.variants.map(function(variant,index){
 return Contracts.createRecord('resource',{
  playlistId:playlist.id,
  role:'variant',
  format:'hls',
  bandwidth:variant.bandwidth,
  codecs:variant.codecs.split(','),
  location:Contracts.redactLocation(variant.uri),
  status:'referenced'
 });
});
resources.push(Contracts.createRecord('resource',{
 playlistId:playlist.id,
 role:'rendition',
 format:'hls-audio',
 location:Contracts.redactLocation(parsed.renditions[0].uri),
 status:'referenced'
}));
resources.forEach(function(resource){playlist.data.resourceIds.push(resource.id);});

var correlationId=Contracts.createId('cor');
var capture=Contracts.createRecord('capture',{
 workspaceId:workspace.id,
 playlistId:playlist.id,
 sourceId:source.id,
 providerId:provider.id,
 correlationId:correlationId,
 capturedAt:new Date().toISOString(),
 purpose:'synthetic-contract-validation',
 evidencePartIds:[],
 provenance:{origin:'local-fixture',method:'test-fixture'}
});
var evidencePart=Contracts.createRecord('evidence-part',{
 captureId:capture.id,
 partNumber:1,
 label:'master.m3u8',
 mediaType:'application/vnd.apple.mpegurl',
 byteLength:raw.length,
 sha256:originalDigest,
 immutable:true,
 storageRef:'fixture:tests/stx-sample-master.m3u8',
 capturedAt:new Date().toISOString()
});
capture.data.evidencePartIds.push(evidencePart.id);
var analysis=Contracts.createRecord('analysis',{
 workspaceId:workspace.id,
 playlistId:playlist.id,
 captureId:capture.id,
 evidencePartIds:[evidencePart.id],
 parser:{id:'YozoraPlaylistInspector',version:'shared-parser-v1'},
 inputDigest:originalDigest,
 status:'complete',
 resultRef:'test-result:master-playlist'
});

var records=[workspace,provider,source,playlist].concat(resources,[capture,evidencePart,analysis]);
records.forEach(function(record){
 assert.strictEqual(Contracts.validateRecord(record).valid,true,record.kind+' envelope should validate');
});
assert.strictEqual(workspace.data.primaryPlaylistId,playlist.id);
assert.strictEqual(source.data.playlistId,playlist.id);
assert.strictEqual(capture.data.evidencePartIds[0],evidencePart.id);
assert.strictEqual(analysis.data.evidencePartIds[0],evidencePart.id);
assert.strictEqual(playlist.data.resourceIds.length,3);

var ingested=Contracts.createEvent('playlist.ingested',{
 format:'hls',
 role:'master',
 resourceCount:resources.length
},{
 correlationId:correlationId,
 workspaceId:workspace.id,
 playlistId:playlist.id,
 providerId:provider.id,
 sourceId:source.id,
 producer:{runtime:'lab',module:'stx-fixture-test',version:'1'}
});
var analyzed=Contracts.createEvent('playlist.analyzed',{
 analysisId:analysis.id,
 evidencePartId:evidencePart.id,
 parserVersion:'shared-parser-v1'
},{
 correlationId:correlationId,
 causationId:ingested.eventId,
 workspaceId:workspace.id,
 playlistId:playlist.id,
 providerId:provider.id,
 sourceId:source.id,
 producer:{runtime:'lab',module:'stx-fixture-test',version:'1'}
});
assert.strictEqual(Contracts.validateEvent(ingested).valid,true);
assert.strictEqual(Contracts.validateEvent(analyzed).valid,true);
assert.strictEqual(analyzed.correlationId,ingested.correlationId);
assert.strictEqual(analyzed.causationId,ingested.eventId);

var digestAfterAnalysis=crypto.createHash('sha256').update(raw).digest('hex');
assert.strictEqual(digestAfterAnalysis,originalDigest,'analysis must not mutate original fixture bytes');
assert.strictEqual(evidencePart.data.sha256,originalDigest);
assert.strictEqual(evidencePart.data.byteLength,raw.length);
assert.strictEqual(JSON.stringify(source.data.location).indexOf('master.m3u8'),-1,'durable source metadata must not expose raw path values');

console.log('STX synthetic playlist lifecycle tests passed.');
