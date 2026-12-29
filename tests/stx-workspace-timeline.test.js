'use strict';
var assert=require('assert');
var Timeline=require('../preview/stx-workspace-timeline');
var events=[
 {eventId:'a',kind:'old',occurredAt:'2026-12-29T09:00:00.000Z',workspaceId:'w1',playlistId:'p1',correlationId:'c1'},
 {eventId:'b',kind:'new',occurredAt:'2026-12-29T11:00:00.000Z',workspaceId:'w1',playlistId:'p1',correlationId:'c1'},
 {eventId:'c',kind:'other-playlist',occurredAt:'2026-12-29T12:00:00.000Z',workspaceId:'w1',playlistId:'p2',correlationId:'c2'},
 {eventId:'d',kind:'other-workspace',occurredAt:'2026-12-29T13:00:00.000Z',workspaceId:'w2',playlistId:'p1',correlationId:'c3'},
 {eventId:'e',kind:'workspace-event',occurredAt:'2026-12-29T10:00:00.000Z',workspaceId:'w1',correlationId:'c4'}
];
var selected=Timeline.selectEvents(events,'w1','p1',2);
assert.strictEqual(selected.total,3,'workspace events and matching playlist events are included');
assert.strictEqual(selected.correlationCount,2);
assert.deepStrictEqual(selected.items.map(function(event){return event.eventId;}),['b','e'],'events are newest first and limit is applied');
assert.strictEqual(Timeline.classifyEvent({kind:'provider.health-updated'}),'changes');
assert.strictEqual(Timeline.classifyEvent({kind:'playback.session-started'}),'new');
assert.strictEqual(Timeline.classifyEvent({kind:'delivery.trace-failed'}),'errors');
assert.strictEqual(Timeline.classifyEvent({kind:'investigation.finding-recorded'}),'analysis');
var errorsOnly=Timeline.selectEvents(events.concat([{eventId:'f',kind:'delivery.trace-failed',occurredAt:'2026-12-29T14:00:00.000Z',workspaceId:'w1',playlistId:'p1'}]),'w1','p1',25,'errors');
assert.strictEqual(errorsOnly.total,1,'filters narrow the visible history without changing stored events');
var safe=Timeline.safeEvent({eventId:'x',kind:'playback.started',workspaceId:'w1',payload:{url:'https://cdn.example/master.m3u8?token=abc&expires=1',authorization:'Bearer abc',message:'GET https://cdn.example/segment.ts?sig=secret',status:200}});
assert.strictEqual(safe.payload.authorization,'[redacted]');
assert.ok(safe.payload.url.indexOf('token=abc')===-1);
assert.ok(safe.payload.message.indexOf('sig=secret')===-1);
assert.strictEqual(safe.payload.status,200);
console.log('STX workspace timeline tests passed.');