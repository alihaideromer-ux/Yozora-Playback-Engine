(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.YozoraRequestInspector=factory();
})(typeof window!=='undefined'?window:this,function(){
'use strict';
var SECRET=/^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-key|x-auth-token|x-csrf-token|x-xsrf-token|x-session-token)$/i;
function safeValue(name,value){if(SECRET.test(name))return '[REDACTED]';if(String(name).toLowerCase()==='referer')return safeUrl(value);return String(value==null?'':value);}
function safeUrl(value){
 try{var u=new URL(value);var query=[];u.searchParams.forEach(function(v,k){query.push(k+'=[REDACTED]');});return u.origin+u.pathname+(query.length?'?'+query.join('&'):'');}
 catch(e){return String(value||'').split('?')[0];}
}
function shellTokens(input){
 var out=[],token='',quote='',escape=false;
 for(var i=0;i<input.length;i++){
  var ch=input.charAt(i);
  if(escape){token+=ch;escape=false;continue;}
  if(ch==='\\'&&quote!=="'"){escape=true;continue;}
  if(quote){if(ch===quote)quote='';else token+=ch;continue;}
  if(ch==="'"||ch==='"'){quote=ch;continue;}
  if(/\s/.test(ch)){if(token){out.push(token);token='';}continue;}
  token+=ch;
 }
 if(escape)token+='\\';
 if(token)out.push(token);
 return out;
}
function fromCurl(input){
 var tokens=shellTokens(String(input||'').replace(/^\s*curl\s+/i,'')),headers={},url='',method='GET';
 for(var i=0;i<tokens.length;i++){
  var t=tokens[i],v;
  if(t==='-H'||t==='--header'){v=tokens[++i]||'';}
  else if(t.indexOf('--header=')===0||t.indexOf('-H')===0&&t.length>2){v=t.indexOf('--header=')===0?t.slice(9):t.slice(2);}
  else if(t==='-X'||t==='--request'){method=(tokens[++i]||'GET').toUpperCase();}
  else if(t.indexOf('--url=')===0){url=t.slice(6);}
  else if(/^https?:\/\//i.test(t)&&!url){url=t;}
  else continue;
  if(v!==undefined){var at=v.indexOf(':');if(at>0){var name=v.slice(0,at).trim().toLowerCase();headers[name]=v.slice(at+1).trim();}}
 }
 if(!url)throw new Error('No request URL found in the cURL command.');
 return {method:method,url:url,headers:headers,source:'cURL'};
}
function fromHar(input){
 var data=typeof input==='string'?JSON.parse(input):input;
 var entries=data&&data.log&&data.log.entries;var selected=entries&&entries.length?entries.find(function(entry){return entry&&entry.request&&/m3u8/i.test(entry.request.url||'');})||entries[0]:null;var request=selected?selected.request:data&&data.request?data.request:data;
 if(!request||!request.url)throw new Error('No HAR request URL found. Import a HAR file or a single HAR request object.');
 var headers={};
 (request.headers||[]).forEach(function(h){if(h&&h.name)headers[String(h.name).toLowerCase()]=String(h.value||'');});
 return {method:String(request.method||'GET').toUpperCase(),url:String(request.url),headers:headers,source:'HAR'};
}
function parse(input){
 var text=String(input||'').trim();if(!text)throw new Error('Paste a HAR request or Copy as cURL text first.');
 if(/^curl\s/i.test(text)||/\s--header(?:=|\s)|\s-H\s/.test(text))return fromCurl(text);
 return fromHar(text);
}
function normalize(record){
 var headers={};Object.keys(record.headers||{}).forEach(function(k){headers[k.toLowerCase()]=String(record.headers[k]).trim();});
 return {method:String(record.method||'GET').toUpperCase(),url:safeUrl(record.url),headers:headers,source:record.source||'Manual'};
}
function compare(browser,worker){
 var a=normalize(browser),b=normalize(worker),names={};
 Object.keys(a.headers).forEach(function(k){names[k]=true;});Object.keys(b.headers).forEach(function(k){names[k]=true;});
 var rows=Object.keys(names).sort().map(function(name){
  var av=a.headers[name],bv=b.headers[name],secret=SECRET.test(name);
  var state=av===undefined?'worker-only':bv===undefined?'browser-only':secret?'present-both-values-hidden':av===bv?'match':'different';
  return {name:name,browser:av===undefined?'—':safeValue(name,av),worker:bv===undefined?'—':safeValue(name,bv),state:state};
 });
 return {browser:a,worker:b,rows:rows,counts:{match:rows.filter(function(r){return r.state==='match'||r.state==='present-both-values-hidden';}).length,different:rows.filter(function(r){return r.state==='different';}).length,browserOnly:rows.filter(function(r){return r.state==='browser-only';}).length,workerOnly:rows.filter(function(r){return r.state==='worker-only';}).length}};
}
return {parse:parse,fromCurl:fromCurl,fromHar:fromHar,normalize:normalize,compare:compare,safeUrl:safeUrl};
});
