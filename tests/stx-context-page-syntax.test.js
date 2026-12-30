'use strict';
var fs=require('fs');
var vm=require('vm');
['preview/source-registry.html','preview/provider-compatibility.html','preview/proxy-compatibility.html','preview/embed-adapter.html','preview/provider-profile.html'].forEach(function(path){
 var html=fs.readFileSync(path,'utf8'),scripts=[],match,re=/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi;
 while((match=re.exec(html)))if(match[1].trim())scripts.push(match[1]);
 scripts.forEach(function(source,index){new vm.Script(source,{filename:path+'#inline-'+index});});
});
process.stdout.write('STX context page inline scripts parse successfully.\n');
