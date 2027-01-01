(function(global){
'use strict';
var issues=[],failedScripts={},fallbacks={
 'https://cdn.jsdelivr.net/npm/artplayer@5.3.0/dist/artplayer.js':'https://unpkg.com/artplayer@5.3.0/dist/artplayer.js',
 'https://cdn.jsdelivr.net/npm/hls.js@1.5.15/dist/hls.min.js':'https://unpkg.com/hls.js@1.5.15/dist/hls.min.js'
};
function addIssue(message,severity){var key=String(message);if(!issues.some(function(item){return item.message===key;}))issues.push({message:key,severity:severity||'warning'});render();}
function render(){
 if(!global.document||!global.document.body)return;
 var panel=global.document.getElementById('stxBrowserHealth');
 if(!panel){panel=global.document.createElement('aside');panel.id='stxBrowserHealth';panel.setAttribute('role','alert');panel.style.cssText='position:sticky;top:0;z-index:99999;padding:10px 14px;background:#3b2b12;color:#fff1d6;border-bottom:1px solid #8b672e;font:12px/1.5 system-ui,sans-serif;white-space:normal;';global.document.body.insertBefore(panel,global.document.body.firstChild);}
 if(!issues.length){panel.hidden=true;return;}
 panel.hidden=false;panel.textContent='Browser / preview diagnostics: '+issues.map(function(item){return item.message;}).join(' · ');
}
function scriptFailed(src){
 src=String(src||'unknown script');
 if(fallbacks[src]&&!failedScripts[src]){
  failedScripts[src]=true;
  var replacement=global.document.createElement('script');replacement.src=fallbacks[src];replacement.onload=function(){issues=issues.filter(function(item){return item.message.indexOf(src)===-1;});render();};replacement.onerror=function(){addIssue('Both primary and fallback player libraries failed to load: '+src,'error');};
  (global.document.head||global.document.documentElement).appendChild(replacement);
  return;
 }
 addIssue('A page script failed to load: '+src,'error');
}
function check(){
 var required=[];
 if(typeof global.fetch!=='function')required.push('fetch');
 if(typeof global.Promise!=='function')required.push('Promise');
 if(typeof global.URL!=='function')required.push('URL');
 if(!global.indexedDB||typeof global.indexedDB.open!=='function')required.push('IndexedDB');
 if(required.length)addIssue('Required browser features unavailable: '+required.join(', ')+'. The Lab cannot safely initialize in this browser.','error');
 try{var store=global.sessionStorage;if(store){var probe='__stx_probe_test__';store.setItem(probe,'1');store.removeItem(probe);}else throw new Error('missing');}catch(error){addIssue('Session storage is blocked. Probe pairing will work only until this tab is closed or reloaded.','warning');}
 try{var local=global.localStorage;if(local){var key='__stx_local_test__';local.setItem(key,'1');local.removeItem(key);}else throw new Error('missing');}catch(error){addIssue('Local storage is blocked. The selected playlist may not be remembered between visits.','warning');}
 if(!global.crypto||!global.crypto.subtle)addIssue('Web Crypto is unavailable. Evidence fingerprints will use a deterministic compatibility hash.','warning');
 if(typeof global.TextEncoder!=='function')addIssue('TextEncoder is unavailable. UTF-8 compatibility encoding will be used.','warning');
 (global.__STX_SCRIPT_ERRORS||[]).forEach(function(src){scriptFailed(src);});
}
if(global.addEventListener){
 global.addEventListener('error',function(event){if(event&&event.target&&event.target.tagName==='SCRIPT'){scriptFailed(event.target.src||'inline script');return;}if(event&&event.message)addIssue('Runtime error: '+String(event.message).slice(0,180),'error');},true);
 global.addEventListener('unhandledrejection',function(event){var reason=event&&event.reason;addIssue('Unhandled browser task error: '+String(reason&&reason.message||reason||'unknown').slice(0,180),'error');});
}
if(global.document){if(global.document.readyState==='loading')global.document.addEventListener('DOMContentLoaded',check);else check();}
global.STXBrowserCompat={scriptFailed:scriptFailed,check:check,issues:function(){return issues.slice();}};
})(window);
