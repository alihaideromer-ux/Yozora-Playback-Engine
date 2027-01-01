'use strict';
var fs=require('fs');
var path=require('path');
var crypto=require('crypto');
var root=path.resolve(__dirname,'..');
function arg(name,fallback){var i=process.argv.indexOf('--'+name);return i>=0?process.argv[i+1]:fallback;}
function main(){
 var out=path.resolve(root,arg('out','workers/runtime-distribution/public'));
 var source=path.join(root,'src/yozora-watch-loader.js');
 var bytes=fs.readFileSync(source);
 var text=bytes.toString('utf8');
 var match=text.match(/var VERSION=['"]([^'"]+)['"]/);
 if(!match)throw new Error('Could not read Loader VERSION from source.');
 var target=path.join(out,'bootstrap','yozora-watch-loader.js');
 fs.mkdirSync(path.dirname(target),{recursive:true});
 fs.writeFileSync(target,bytes);
 var integrity='sha384-'+crypto.createHash('sha384').update(bytes).digest('base64');
 var metadata={loaderVersion:match[1],path:'/bootstrap/yozora-watch-loader.js',integrity:integrity,bytes:bytes.length};
 fs.writeFileSync(path.join(out,'bootstrap','loader-integrity.json'),JSON.stringify(metadata,null,2)+'\n');
 process.stdout.write(JSON.stringify({loaderVersion:metadata.loaderVersion,path:metadata.path,integrity:metadata.integrity,bytes:metadata.bytes},null,2)+'\n');
}
try{main();}catch(error){process.stderr.write(error.stack+'\n');process.exitCode=1;}
