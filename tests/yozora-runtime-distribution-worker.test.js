'use strict';
var assert=require('assert');
var fs=require('fs');
var vm=require('vm');
var source=fs.readFileSync(__dirname+'/../workers/runtime-distribution/src/index.js','utf8');
function Headers(initial){this.values={};var self=this;if(initial){var source=initial.values||initial;Object.keys(source).forEach(function(k){self.set(k,source[k]);});}}
Headers.prototype.set=function(k,v){this.values[String(k).toLowerCase()]=String(v);};
Headers.prototype.get=function(k){return this.values[String(k).toLowerCase()]||null;};
function Response(body,options){options=options||{};this.body=body;this.status=options.status||200;this.statusText=options.statusText||'OK';this.headers=new Headers(options.headers);}
var context={URL:URL,Headers:Headers,Response:Response,Object:Object,Promise:Promise};
vm.runInNewContext(source.replace('export default {','globalThis.__worker = {'),context);
var worker=context.__worker;
function test(name,fn){try{fn();process.stdout.write('✓ '+name+'\n');}catch(error){process.stderr.write('✗ '+name+'\n'+error.stack+'\n');process.exitCode=1;}}
async function run(){
 var calls=0,env={ASSETS:{fetch:async function(request){calls++;return new Response('asset',{status:200,headers:{'Content-Type':'application/json','ETag':'abc'}});}}};
 var release=await worker.fetch(new RequestLike('https://runtime.example/releases/0.1.0/manifest.json'),env);
 test('release assets receive immutable cache and cross-origin SRI headers',function(){
  assert.strictEqual(release.headers.get('cache-control'),'public, max-age=31536000, immutable');
  assert.strictEqual(release.headers.get('access-control-allow-origin'),' *'.trim());
  assert.strictEqual(release.headers.get('cross-origin-resource-policy'),'cross-origin');
  assert.strictEqual(release.headers.get('x-content-type-options'),'nosniff');
  assert.strictEqual(release.headers.get('etag'),'abc');
 });
 var channel=await worker.fetch(new RequestLike('https://runtime.example/channels/stable.json'),env);
 test('channel pointers are short-cache and revalidated',function(){assert.strictEqual(channel.headers.get('cache-control'),'public, max-age=30, must-revalidate');});
 var bootstrap=await worker.fetch(new RequestLike('https://runtime.example/bootstrap/yozora-watch-loader.js'),env);
 test('stable bootstrap has a bounded cache lifetime',function(){assert.strictEqual(bootstrap.headers.get('cache-control'),'public, max-age=300, must-revalidate');});
 var options=await worker.fetch(new RequestLike('https://runtime.example/channels/stable.json','OPTIONS'),env);
 test('CORS preflight is answered without touching static assets',function(){assert.strictEqual(options.status,204);assert.strictEqual(options.headers.get('access-control-allow-origin'),'*');assert.strictEqual(calls,3);});
 var denied=await worker.fetch(new RequestLike('https://runtime.example/channels/stable.json','POST'),env);
 test('unsupported methods are rejected',function(){assert.strictEqual(denied.status,405);assert.strictEqual(denied.headers.get('allow'),'GET, HEAD, OPTIONS');});
}
function RequestLike(url,method){this.url=url;this.method=method||'GET';}
run().catch(function(error){process.stderr.write(error.stack+'\n');process.exitCode=1;});
