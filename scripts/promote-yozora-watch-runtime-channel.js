'use strict';
var fs=require('fs');
var path=require('path');
var root=path.resolve(__dirname,'..');
function arg(name){var i=process.argv.indexOf('--'+name);return i>=0?process.argv[i+1]:null;}
function exists(file){return fs.existsSync(file);}
function main(){
 var channel=arg('channel'),version=arg('version'),fallback=arg('fallback');
 if(channel!=='stable'&&channel!=='staging')throw new Error('Channel must be stable or staging.');
 if(!version||!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version))throw new Error('A valid --version is required.');
 var out=path.resolve(root,arg('out')||'workers/runtime-distribution/public');
 var activeManifest=path.join(out,'releases',version,'manifest.json');
 if(!exists(activeManifest))throw new Error('Cannot promote missing release '+version+'. Build it first.');
 var manifest=JSON.parse(fs.readFileSync(activeManifest,'utf8'));
 if(manifest.version!==version)throw new Error('Release manifest version mismatch.');
 var fallbackPointer=null;
 if(fallback){
  if(fallback===version)throw new Error('Fallback must be a different known-good release.');
  var fallbackManifest=path.join(out,'releases',fallback,'manifest.json');
  if(!exists(fallbackManifest))throw new Error('Cannot use missing fallback release '+fallback+'.');
  var fallbackData=JSON.parse(fs.readFileSync(fallbackManifest,'utf8'));
  if(fallbackData.version!==fallback)throw new Error('Fallback manifest version mismatch.');
  fallbackPointer={version:fallback,manifest:'/releases/'+fallback+'/manifest.json'};
 }
 var pointer={
  manifestVersion:1,
  channel:channel,
  active:{version:version,manifest:'/releases/'+version+'/manifest.json'},
  fallback:fallbackPointer
 };
 var target=path.join(out,'channels',channel+'.json');
 fs.mkdirSync(path.dirname(target),{recursive:true});
 fs.writeFileSync(target,JSON.stringify(pointer,null,2)+'\n');
 process.stdout.write(JSON.stringify({channel:channel,active:version,fallback:fallback||null,path:path.relative(out,target)},null,2)+'\n');
}
try{main();}catch(error){process.stderr.write(error.stack+'\n');process.exitCode=1;}
