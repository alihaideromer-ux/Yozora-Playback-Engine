'use strict';
var assert=require('assert');
var Contracts=require('../src/stx-contracts');

assert.strictEqual(Contracts.contract,'stx');
assert.strictEqual(Contracts.contractVersion,1);
assert.ok(Contracts.recordKinds.indexOf('playlist')!==-1);

var firstId=Contracts.createId('playlist');
var secondId=Contracts.createId('playlist');
assert.ok(/^playlist_[a-f0-9]{32}$/.test(firstId),'IDs use a stable prefix and opaque random suffix');
assert.notStrictEqual(firstId,secondId,'IDs should be unique across consecutive calls');
assert.throws(function(){Contracts.createId('');},/prefix/);

var record=Contracts.createRecord('playlist',{format:'hls',resourceIds:[]},{id:firstId,createdAt:'2026-12-29T00:00:00.000Z'});
assert.strictEqual(record.id,firstId);
assert.strictEqual(record.revision,1);
var generatedPlaylist=Contracts.createRecord('playlist',{format:'hls'});
assert.ok(/^pl_[a-f0-9]{32}$/.test(generatedPlaylist.id),'playlist records use the documented pl_ prefix');
assert.deepStrictEqual(Contracts.validateRecord(record,'playlist'),{valid:true,errors:[]});
assert.strictEqual(Contracts.validateRecord(record,'source').valid,false);
assert.strictEqual(Contracts.validateRecord(Object.assign({},record,{contractVersion:2})).valid,false);
assert.strictEqual(Contracts.validateRecord(Object.assign({},record,{data:null})).valid,false);
assert.throws(function(){Contracts.createRecord('playlist',[]);},/object/);

var event=Contracts.createEvent('playlist.ingested',{format:'hls'},{
 correlationId:'cor_test_1',
 workspaceId:'ws_test_1',
 playlistId:'pl_test_1',
 producer:{runtime:'browser',module:'playlist-inspector',version:'1.0.0'}
});
assert.strictEqual(event.correlationId,'cor_test_1');
assert.strictEqual(event.workspaceId,'ws_test_1');
assert.deepStrictEqual(Contracts.validateEvent(event,'playlist.ingested'),{valid:true,errors:[]});
assert.strictEqual(Contracts.validateEvent(Object.assign({},event,{correlationId:''})).valid,false);
assert.strictEqual(Contracts.validateEvent(Object.assign({},event,{producer:{runtime:'unknown',module:'test'}})).valid,false);
assert.throws(function(){Contracts.createEvent('test',[]);},/object/);

var redacted=Contracts.redactLocation('https://cdn.example/path/master.m3u8?token=secret&quality=720');
assert.strictEqual(redacted.host,'cdn.example');
assert.strictEqual(redacted.pathFingerprint,'segments:2;ext:m3u8');
assert.strictEqual(redacted.pathFingerprint.indexOf('master'),-1,'path values must not be persisted');
assert.deepStrictEqual(redacted.queryKeys,['quality','token']);
assert.strictEqual(JSON.stringify(redacted).indexOf('secret'),-1,'redacted locations must not retain query values');
assert.strictEqual(Contracts.redactLocation('not a URL').redaction,'full');

console.log('STX shared contract tests passed.');
