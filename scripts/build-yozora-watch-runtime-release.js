'use strict';
var fs=require('fs');
var path=require('path');
var crypto=require('crypto');
var packageJson=require('../package.json');
var root=path.resolve(__dirname,'..');
var PINNED={hls:'1.5.15',artplayer:'5.2.5'};
var FILES=[
  {source:'hls.min.js',name:'hls.min.js',type:'script'},
  {source:'artplayer.js',name:'artplayer.js',type:'script'},
  {source:'src/core/hls-engine.js',name:'hls-engine.js',type:'script'},
  {source:'src/provider-capabilities.js',name:'provider-capabilities.js',type:'script'},
  {source:'src/provider-health.js',name:'provider-health.js',type:'script'},
  {source:'src/source-health.js',name:'source-health.js',type:'script'},
  {source:'src/yozora-stream.js',name:'yozora-stream.js',type:'script'},
  {source:'src/yozora-playback.js',name:'yozora-playback.js',type:'script'},
  {source:'src/yozora-watch-ui.js',name:'yozora-watch-ui.js',type:'script'},
  {source:'src/yozora-watch-runtime.js',name:'yozora-watch-runtime.js',type:'script'},
  {source:'src/yozora-playback.css',name:'yozora-playback.css',type:'style'}
];
function arg(name,fallback){var i=process.argv.indexOf('--'+name);return i>=0?process.argv[i+1]:fallback;}
function mkdir(dir){fs.mkdirSync(dir,{recursive:true});}
function read(file){return fs.readFileSync(file);}
function writeJson(file,value){mkdir(path.dirname(file));fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n');}
function sri(bytes){return 'sha384-'+crypto.createHash('sha384').update(bytes).digest('base64');}
function copy(from,to){mkdir(path.dirname(to));fs.copyFileSync(from,to);}
function runtimeVersion(){
 var source=fs.readFileSync(path.join(root,'src/yozora-watch-runtime.js'),'utf8');
 var match=source.match(/RUNTIME_VERSION\s*=\s*['"]([^'"]+)['"]/);
 if(!match)throw new Error('Could not read RUNTIME_VERSION from the Runtime source.');
 return match[1];
}
function main(){
 var version=arg('version',runtimeVersion());
 var out=path.resolve(root,arg('out','workers/runtime-distribution/public'));
 var vendor=path.resolve(root,arg('vendor-dir','vendor/watch-runtime'));
 var commit=arg('commit',process.env.GITHUB_SHA||'local');
 if(!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version))throw new Error('Runtime version must be SemVer.');
 if(version!==runtimeVersion())throw new Error('Requested release version '+version+' does not match source RUNTIME_VERSION '+runtimeVersion()+'.');
 var releaseRoot=path.join(out,'releases',version),assetRoot=path.join(releaseRoot,'assets');
 var assets=[];
 FILES.forEach(function(file,index){
  var source=file.source.indexOf('src/')===0?path.join(root,file.source):path.join(vendor,file.source);
  if(!fs.existsSync(source))throw new Error('Missing release input: '+source);
  var bytes=read(source),target=path.join(assetRoot,file.name);
  mkdir(assetRoot);fs.writeFileSync(target,bytes);
  assets.push({name:file.name,path:'/releases/'+version+'/assets/'+file.name,type:file.type,order:index+1,mimeType:file.type==='style'?'text/css':'application/javascript',integrity:sri(bytes),bytes:bytes.length});
 });
 var engineCompatibility={min:'0.6.0',maxExclusive:'1.0.0'};
 var manifest={
  manifestVersion:1,
  version:version,
  runtime:{version:version,entry:'/releases/'+version+'/assets/yozora-watch-runtime.js',style:'/releases/'+version+'/assets/yozora-playback.css'},
  engineVersion:packageJson.version,
  engineCompatibility:engineCompatibility,
  hostContract:{min:1,max:1},
  vendor:{hlsJs:PINNED.hls,artPlayer:PINNED.artplayer},
  sourceCommit:commit,
  assets:assets
 };
 var licenseRoot=path.join(releaseRoot,'licenses');
 ['hls.js-LICENSE','artplayer-LICENSE'].forEach(function(name){var source=path.join(vendor,'licenses',name);if(!fs.existsSync(source))throw new Error('Missing vendor license: '+source);copy(source,path.join(licenseRoot,name));});
 manifest.licenses=['/releases/'+version+'/licenses/hls.js-LICENSE','/releases/'+version+'/licenses/artplayer-LICENSE'];
 writeJson(path.join(releaseRoot,'manifest.json'),manifest);
 var bootstrapPath=null;
 if(arg('skip-bootstrap','false')!=='true'){
  var loader=read(path.join(root,'src/yozora-watch-loader.js'));
  bootstrapPath=path.join(out,'bootstrap','yozora-watch-loader.js');
  mkdir(path.dirname(bootstrapPath));fs.writeFileSync(bootstrapPath,loader);
  writeJson(path.join(out,'bootstrap','loader-integrity.json'),{
   loaderVersion:(loader.toString('utf8').match(/var VERSION=['"]([^'"]+)['"]/)||[])[1],
   path:'/bootstrap/yozora-watch-loader.js',
   integrity:sri(loader),
   bytes:loader.length
  });
 }
 var summary={version:version,engineVersion:packageJson.version,releaseManifest:path.relative(out,path.join(releaseRoot,'manifest.json')),bootstrap:bootstrapPath?path.relative(out,bootstrapPath):null,assetCount:assets.length,integritiesVerified:true};
 process.stdout.write(JSON.stringify(summary,null,2)+'\n');
}
try{main();}catch(error){process.stderr.write(error.stack+'\n');process.exitCode=1;}
