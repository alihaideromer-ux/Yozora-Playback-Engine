'use strict';
var assert=require('assert');
var fs=require('fs');
var os=require('os');
var path=require('path');
var crypto=require('crypto');
var child=require('child_process');
var vm=require('vm');
var root=path.resolve(__dirname,'..');
var build=path.join(root,'scripts/build-yozora-watch-runtime-release.js');
var promote=path.join(root,'scripts/promote-yozora-watch-runtime-channel.js');
var packageLoader=path.join(root,'scripts/package-yozora-watch-runtime-loader.js');
var loader=fs.readFileSync(path.join(root,'src/yozora-watch-loader.js'),'utf8');
var runtimeSource=fs.readFileSync(path.join(root,'src/yozora-watch-runtime.js'),'utf8');
var runtimeVersionLine=runtimeSource.split(/\r?\n/).filter(function(line){return line.indexOf('RUNTIME_VERSION=')>=0;})[0];
if(!runtimeVersionLine)throw new Error('Could not read Runtime version for release tests.');
var currentRuntimeVersion=runtimeVersionLine.split('=')[1].split(';')[0].replace(/["']/g,'').trim();
var pending=[];
function mkdir(dir){fs.mkdirSync(dir,{recursive:true});}
function write(file,value){mkdir(path.dirname(file));fs.writeFileSync(file,value);}
function run(script,args,expectFailure){
 var result=child.spawnSync(process.execPath,[script].concat(args),{cwd:root,encoding:'utf8'});
 if(expectFailure)assert.notStrictEqual(result.status,0,result.stdout);
 else assert.strictEqual(result.status,0,result.stderr);
 return result;
}
function digest(bytes){return 'sha384-'+crypto.createHash('sha384').update(bytes).digest('base64');}
function test(name,fn){
 pending.push(Promise.resolve().then(fn).then(function(){process.stdout.write('✓ '+name+'\n');},function(error){process.stderr.write('✗ '+name+'\n'+error.stack+'\n');process.exitCode=1;}));
}
function node(tag){
 return {tagName:tag,children:[],parentNode:null,attributes:{},setAttribute:function(k,v){this.attributes[k]=v;},
  appendChild:function(n){this.children.push(n);n.parentNode=this;return n;},
  removeChild:function(n){this.children=this.children.filter(function(x){return x!==n;});n.parentNode=null;},
  get firstChild(){return this.children[0]||null;}};
}
function makeLoaderHarness(failActive){
 var loaded=[],target=node('target'),head=node('head');
 var active={manifestVersion:1,version:'0.1.0',runtime:{version:'0.1.0',entry:'/releases/0.1.0/assets/one.js',style:'/releases/0.1.0/assets/style.css'},engineVersion:'0.6.0',
  engineCompatibility:{min:'0.6.0',maxExclusive:'1.0.0'},hostContract:{min:1,max:1},
  assets:[{name:'one.js',path:'/releases/0.1.0/assets/one.js',type:'script',order:1,integrity:'sha384-AAAA='},
   {name:'style.css',path:'/releases/0.1.0/assets/style.css',type:'style',order:2,integrity:'sha384-BBBB='}]};
 var fallback={manifestVersion:1,version:'0.0.9',runtime:{version:'0.0.9',entry:'/releases/0.0.9/assets/fallback.js',style:'/releases/0.0.9/assets/fallback.css'},engineVersion:'0.6.0',
  engineCompatibility:{min:'0.6.0',maxExclusive:'1.0.0'},hostContract:{min:1,max:1},
  assets:[{name:'fallback.js',path:'/releases/0.0.9/assets/fallback.js',type:'script',order:1,integrity:'sha384-CCCC='},
   {name:'fallback.css',path:'/releases/0.0.9/assets/fallback.css',type:'style',order:2,integrity:'sha384-DDDD='}]};
 var pointer={manifestVersion:1,channel:'staging',engine:{workerBase:'https://yozora-hls-proxy-staging.alihaideromer.workers.dev',proxyPath:'/proxy/stream'},active:{version:'0.1.0',manifest:'/releases/0.1.0/manifest.json'},
  fallback:{version:'0.0.9',manifest:'/releases/0.0.9/manifest.json'}};
 var store={};
 var win={location:{href:'https://runtime.example/'},localStorage:{getItem:function(key){return store[key]||null;},setItem:function(key,value){store[key]=value;}},fetch:function(url){
  if(url.indexOf('/channels/staging.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve(pointer);}});
  if(url.indexOf('/releases/0.1.0/manifest.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve(active);}});
  if(url.indexOf('/releases/0.0.9/manifest.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve(fallback);}});
  return Promise.resolve({ok:false,status:404});
 }};
 var doc={head:head,createElement:node};
 head.appendChild=function(n){
  this.children.push(n);n.parentNode=this;loaded.push({tag:n.tagName,src:n.src||n.href||''});
  Promise.resolve().then(function(){
   if(n.tagName==='script'&&failActive&&n.src.indexOf('/0.1.0/')>=0)n.onerror();
   else if(n.onload)n.onload();
  });
  return n;
 };
 win.document=doc;
 win.YozoraWatchRuntime={mount:function(options){return Promise.resolve({mounted:true,options:options});}};
 var context={window:win,document:doc,URL:URL,Promise:Promise,Error:Error,String:String,Number:Number,
  Array:Array,Object:Object,isFinite:isFinite};
 vm.runInNewContext(loader,context);
 return {window:win,document:doc,target:target,loaded:loaded};
}
test('release loader source parses as a classic browser script',function(){new vm.Script(loader,{filename:'yozora-watch-loader.js'});});
test('release packaging computes SRI over exact bytes and preserves script order',function(){
 var temp=fs.mkdtempSync(path.join(os.tmpdir(),'yozora-release-')),vendor=path.join(temp,'vendor'),out=path.join(temp,'out');
 ['hls.min.js','artplayer.js'].forEach(function(name){write(path.join(vendor,name),'vendor:'+name);});
 ['hls.js-LICENSE','artplayer-LICENSE'].forEach(function(name){write(path.join(vendor,'licenses',name),'license:'+name);});
 run(build,['--version',currentRuntimeVersion,'--out',out,'--vendor-dir',vendor,'--commit','test-sha']);
 var manifest=JSON.parse(fs.readFileSync(path.join(out,'releases',currentRuntimeVersion,'manifest.json'),'utf8'));
 assert.strictEqual(manifest.version,currentRuntimeVersion);
 assert.strictEqual(manifest.assets.length,11);
 assert.strictEqual(manifest.assets[0].name,'hls.min.js');
 assert.strictEqual(manifest.assets[1].name,'artplayer.js');
 assert.strictEqual(manifest.assets[10].type,'style');
 manifest.assets.forEach(function(asset){
  var bytes=fs.readFileSync(path.join(out,asset.path.replace(/^\//,'')));
  assert.strictEqual(asset.integrity,digest(bytes));
 });
 var loaderBytes=fs.readFileSync(path.join(out,'bootstrap/yozora-watch-loader.js'));
 var loaderInfo=JSON.parse(fs.readFileSync(path.join(out,'bootstrap/loader-integrity.json'),'utf8'));
 assert.strictEqual(loaderInfo.integrity,digest(loaderBytes));
 assert.strictEqual(loaderInfo.loaderVersion,'1.1.0');
 assert.ok(fs.existsSync(path.join(out,'releases',currentRuntimeVersion,'licenses/hls.js-LICENSE')));
});
test('release asset builds cannot overwrite the current bootstrap loader',function(){
 var temp=fs.mkdtempSync(path.join(os.tmpdir(),'yozora-bootstrap-')),vendor=path.join(temp,'vendor'),out=path.join(temp,'out');
 ['hls.min.js','artplayer.js'].forEach(function(name){write(path.join(vendor,name),'vendor:'+name);});
 ['hls.js-LICENSE','artplayer-LICENSE'].forEach(function(name){write(path.join(vendor,'licenses',name),'license:'+name);});
 var bootstrap=path.join(out,'bootstrap/yozora-watch-loader.js');
 write(bootstrap,'legacy-loader');
 write(path.join(out,'bootstrap/loader-integrity.json'),JSON.stringify({loaderVersion:'1.0.0'}));
 run(build,['--version',currentRuntimeVersion,'--out',out,'--vendor-dir',vendor,'--commit','test-sha','--skip-bootstrap','true']);
 assert.strictEqual(fs.readFileSync(bootstrap,'utf8'),'legacy-loader','release asset build must leave shared bootstrap untouched');
 write(bootstrap,'legacy-fallback-loader');
 write(path.join(out,'bootstrap/loader-integrity.json'),JSON.stringify({loaderVersion:'1.0.0'}));
 run(packageLoader,['--out',out]);
 var bytes=fs.readFileSync(bootstrap);
 var metadata=JSON.parse(fs.readFileSync(path.join(out,'bootstrap/loader-integrity.json'),'utf8'));
 assert.strictEqual(bytes.toString('utf8'),loader);
 assert.strictEqual(metadata.loaderVersion,'1.1.0');
 assert.strictEqual(metadata.integrity,digest(bytes));
});
test('release build refuses version/source mismatch',function(){
 var temp=fs.mkdtempSync(path.join(os.tmpdir(),'yozora-release-invalid-'));
 run(build,['--version','9.9.9','--out',path.join(temp,'out'),'--vendor-dir',path.join(temp,'vendor')],true);
});
test('channel promotion creates active and last-known-good pointers',function(){
 var temp=fs.mkdtempSync(path.join(os.tmpdir(),'yozora-channel-')),out=path.join(temp,'out');
 ['0.1.0','0.0.9'].forEach(function(version){write(path.join(out,'releases',version,'manifest.json'),JSON.stringify({version:version}));});
 run(promote,['--channel','staging','--version','0.1.0','--fallback','0.0.9','--out',out]);
 var pointer=JSON.parse(fs.readFileSync(path.join(out,'channels/staging.json'),'utf8'));
 assert.strictEqual(pointer.channel,'staging');assert.strictEqual(pointer.active.version,'0.1.0');assert.strictEqual(pointer.fallback.version,'0.0.9');
 assert.strictEqual(pointer.engine.workerBase,'https://yozora-hls-proxy-staging.alihaideromer.workers.dev');
 assert.strictEqual(pointer.engine.proxyPath,'/proxy/stream');
 run(promote,['--channel','stable','--version','0.1.0','--out',out],true);
 run(promote,['--channel','stable','--version','0.1.0','--worker-base','https://yozora-hls-proxy.alihaideromer.workers.dev','--out',out]);
 assert.strictEqual(JSON.parse(fs.readFileSync(path.join(out,'channels/stable.json'),'utf8')).fallback,null);
 run(promote,['--channel','stable','--version','0.1.0','--worker-base','https://yozora-hls-proxy.alihaideromer.workers.dev','--fallback','8.8.8','--out',out],true);
});
test('loader loads same-origin SRI assets and mounts the selected Runtime',async function(){
 var h=makeLoaderHarness(false);
 var runtime=await h.window.YozoraWatchRuntimeLoader.mount({target:h.target,channel:'staging',
  manifestUrl:'https://runtime.example/channels/staging.json',context:{contractVersion:1}});
 assert.strictEqual(runtime.mounted,true);
 assert.strictEqual(runtime.releaseInfo.version,'0.1.0');
 assert.strictEqual(runtime.releaseInfo.channel,'staging');
 assert.strictEqual(runtime.releaseInfo.engineVersion,'0.6.0');
 assert.strictEqual(runtime.releaseInfo.fallbackUsed,false);
 assert.strictEqual(runtime.options.workerBase,'https://yozora-hls-proxy-staging.alihaideromer.workers.dev');
 assert.strictEqual(runtime.options.proxyBase,'https://yozora-hls-proxy-staging.alihaideromer.workers.dev/proxy/stream');
 assert.deepStrictEqual(h.loaded.map(function(x){return x.tag;}),['link','script']);
 assert.strictEqual(h.loaded[0].src,'https://runtime.example/releases/0.1.0/assets/style.css');
 assert.strictEqual(h.loaded[1].src,'https://runtime.example/releases/0.1.0/assets/one.js');
});
test('loader rejects channel pointers without Worker configuration even when host options provide one',async function(){
 var h=makeLoaderHarness(false),response=h.window.fetch;
 h.window.fetch=function(url){
  if(url.indexOf('/channels/staging.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve({
   manifestVersion:1,channel:'staging',active:{version:'0.1.0',manifest:'/releases/0.1.0/manifest.json'},fallback:null});}});
  return response(url);
 };
 await assert.rejects(h.window.YozoraWatchRuntimeLoader.mount({target:h.target,channel:'staging',workerBase:'https://yozora-hls-proxy-staging.alihaideromer.workers.dev',
  manifestUrl:'https://runtime.example/channels/staging.json',context:{contractVersion:1}}),/must define Yozora Worker configuration/);
 assert.strictEqual(h.loaded.length,0);
});
test('loader rejects a Worker endpoint outside the Yozora allowlist',async function(){
 var h=makeLoaderHarness(false),response=h.window.fetch;
 h.window.fetch=function(url){
  if(url.indexOf('/channels/staging.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve({
   manifestVersion:1,channel:'staging',engine:{workerBase:'https://evil.example',proxyPath:'/proxy/stream'},
   active:{version:'0.1.0',manifest:'/releases/0.1.0/manifest.json'},fallback:null});}});
  return response(url);
 };
 await assert.rejects(h.window.YozoraWatchRuntimeLoader.mount({target:h.target,channel:'staging',
  manifestUrl:'https://runtime.example/channels/staging.json',context:{contractVersion:1}}),/unapproved Yozora Worker host/);
 assert.strictEqual(h.loaded.length,0);
});
test('loader falls back to the last-known-good release when active asset loading fails',async function(){
 var h=makeLoaderHarness(true);
 var runtime=await h.window.YozoraWatchRuntimeLoader.mount({target:h.target,channel:'staging',
  manifestUrl:'https://runtime.example/channels/staging.json',context:{contractVersion:1}});
 assert.strictEqual(runtime.mounted,true);
 assert.strictEqual(runtime.releaseInfo.version,'0.0.9');
 assert.strictEqual(runtime.releaseInfo.fallbackUsed,true);
 assert.ok(h.loaded.some(function(x){return x.src.indexOf('/releases/0.0.9/assets/fallback.js')>=0;}));
});
test('loader uses a cached valid channel pointer when the channel endpoint returns malformed data',async function(){
 var h=makeLoaderHarness(false);
 var cached={manifestVersion:1,channel:'staging',engine:{workerBase:'https://yozora-hls-proxy-staging.alihaideromer.workers.dev',proxyPath:'/proxy/stream'},active:{version:'0.1.0',manifest:'/releases/0.1.0/manifest.json'},
  fallback:{version:'0.0.9',manifest:'/releases/0.0.9/manifest.json'}};
 h.window.localStorage.setItem('yozora-watch-runtime:staging:https://runtime.example',JSON.stringify(cached));
 h.window.fetch=function(url){
  if(url.indexOf('/channels/staging.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve({broken:true});}});
  if(url.indexOf('/releases/0.1.0/manifest.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve({
   manifestVersion:1,version:'0.1.0',runtime:{version:'0.1.0',entry:'/releases/0.1.0/assets/one.js',style:'/releases/0.1.0/assets/style.css'},
   engineVersion:'0.6.0',engineCompatibility:{min:'0.6.0',maxExclusive:'1.0.0'},hostContract:{min:1,max:1},
   assets:[{name:'one.js',path:'/releases/0.1.0/assets/one.js',type:'script',order:1,integrity:'sha384-AAAA='},
    {name:'style.css',path:'/releases/0.1.0/assets/style.css',type:'style',order:2,integrity:'sha384-BBBB='}]});}});
  return Promise.resolve({ok:false,status:404});
 };
 var runtime=await h.window.YozoraWatchRuntimeLoader.mount({target:h.target,channel:'staging',
  manifestUrl:'https://runtime.example/channels/staging.json',context:{contractVersion:1}});
 assert.strictEqual(runtime.mounted,true);
});
test('loader rejects cross-origin release assets before injecting them',async function(){
 var h=makeLoaderHarness(false),response=h.window.fetch;
 h.window.fetch=function(url){
  if(url.indexOf('/channels/staging.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve({
   manifestVersion:1,channel:'staging',engine:{workerBase:'https://yozora-hls-proxy-staging.alihaideromer.workers.dev',proxyPath:'/proxy/stream'},active:{version:'0.1.0',manifest:'/releases/0.1.0/manifest.json'},fallback:null});}});
  if(url.indexOf('/releases/0.1.0/manifest.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve({
   manifestVersion:1,version:'0.1.0',runtime:{version:'0.1.0',entry:'/releases/0.1.0/assets/evil.js',style:'/releases/0.1.0/assets/style.css'},engineVersion:'0.6.0',
   engineCompatibility:{min:'0.6.0',maxExclusive:'1.0.0'},hostContract:{min:1,max:1},
   assets:[{name:'evil.js',path:'https://evil.example/evil.js',type:'script',order:1,integrity:'sha384-AAAA='},{name:'style.css',path:'/releases/0.1.0/assets/style.css',type:'style',order:2,integrity:'sha384-BBBB='}]});}});
  return response(url);
 };
 await assert.rejects(h.window.YozoraWatchRuntimeLoader.mount({target:h.target,channel:'staging',
  manifestUrl:'https://runtime.example/channels/staging.json',context:{contractVersion:1}}),/manifest origin/);
 assert.strictEqual(h.loaded.length,0);
});
test('loader rejects incompatible host contracts',async function(){
 var h=makeLoaderHarness(false),response=h.window.fetch;
 h.window.fetch=function(url){
  if(url.indexOf('/channels/staging.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve({
   manifestVersion:1,channel:'staging',engine:{workerBase:'https://yozora-hls-proxy-staging.alihaideromer.workers.dev',proxyPath:'/proxy/stream'},active:{version:'0.1.0',manifest:'/releases/0.1.0/manifest.json'},fallback:null});}});
  if(url.indexOf('/releases/0.1.0/manifest.json')>=0)return Promise.resolve({ok:true,json:function(){return Promise.resolve({
   manifestVersion:1,version:'0.1.0',runtime:{version:'0.1.0',entry:'/releases/0.1.0/assets/one.js',style:'/releases/0.1.0/assets/style.css'},engineVersion:'0.6.0',
   engineCompatibility:{min:'0.6.0',maxExclusive:'1.0.0'},hostContract:{min:2,max:2},assets:[]});}});
  return response(url);
 };
 await assert.rejects(h.window.YozoraWatchRuntimeLoader.mount({target:h.target,channel:'staging',
  manifestUrl:'https://runtime.example/channels/staging.json',context:{contractVersion:1}}),/Host contract/);
});
test('manual release workflow validates dispatch inputs without embedding them in shell commands',function(){
 var workflow=fs.readFileSync(path.join(root,'.github/workflows/yozora-watch-runtime-release.yml'),'utf8');
 assert.ok(workflow.indexOf('RELEASE_VERSION: ${{ inputs.version }}')>=0);
 assert.ok(workflow.indexOf('RELEASE_CHANNEL: ${{ inputs.channel }}')>=0);
 assert.ok(workflow.indexOf('FALLBACK_VERSION: ${{ inputs.fallback_version }}')>=0);
 assert.ok(workflow.indexOf('YOZORA_STABLE_WORKER_BASE: ${{ vars.YOZORA_STABLE_WORKER_BASE }}')>=0);
 assert.ok(workflow.indexOf('YOZORA_STABLE_WORKER_BASE repository variable is required for stable promotion')>=0);
 assert.ok(workflow.indexOf('[[ "$RELEASE_VERSION" =~')>=0);
 assert.ok(workflow.indexOf('[[ "$FALLBACK_VERSION" =~')>=0);
 assert.ok(!workflow.includes('"refs/tags/yozora-runtime-v${{ inputs.version }}"'));
 assert.ok(!workflow.includes('--version "${{ inputs.version }}"'));
});
Promise.all(pending).then(function(){if(process.exitCode)process.exitCode=1;});
