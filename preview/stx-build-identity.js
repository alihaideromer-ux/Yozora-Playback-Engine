(function(){
'use strict';
var PANEL_ID='yozora-build-identity';
var REPO='alihaideromer-ux/Yozora-Playback-Engine';
function esc(value){return String(value==null?'':value).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function short(value){return value?String(value).slice(0,8):'unknown';}
function getJson(url,headers){
 return fetch(url,{cache:'no-store',headers:headers||{}}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();});
}
function mount(info,remote){
 if(document.getElementById(PANEL_ID))return;
 var embedded=(document.querySelector('meta[name="yozora-build-commit"]')||{}).content||'';
 var deployed=info&&info.commit||'';
 var branch=info&&info.branch||'unknown';
 var pageMismatch=!!(embedded&&deployed&&embedded!==deployed);
 var remoteKnown=!!(remote&&remote.commit);
 var newer=remoteKnown&&deployed&&remote.commit!==deployed;
 var verified=!!(info&&deployed&&remoteKnown);
 var status=!verified?'CHECK FAILED':pageMismatch?'OLD PAGE':newer?'UPDATE AVAILABLE':'LATEST VERSION';
 var tone=status==='LATEST VERSION'?'#83d6a0':status==='CHECK FAILED'?'#9aa5b5':'#f0bd70';
 var style=document.createElement('style');
 style.textContent='#'+PANEL_ID+'{position:fixed;z-index:99999;right:12px;bottom:12px;font:11px/1.45 Inter,system-ui,sans-serif;color:#e8ebf1}#'+PANEL_ID+' details{background:#11151c;border:1px solid #343c49;border-radius:10px;box-shadow:0 8px 28px #0009;max-width:min(360px,calc(100vw - 24px))}#'+PANEL_ID+' summary{cursor:pointer;list-style:none;padding:9px 11px;display:flex;align-items:center;gap:8px;white-space:nowrap}#'+PANEL_ID+' summary::-webkit-details-marker{display:none}#'+PANEL_ID+' .dot{width:8px;height:8px;border-radius:50%;background:'+tone+';flex:none}#'+PANEL_ID+' .body{border-top:1px solid #2b323d;padding:10px 12px;display:grid;gap:7px}#'+PANEL_ID+' .row{display:grid;grid-template-columns:92px minmax(0,1fr);gap:8px}#'+PANEL_ID+' .key{color:#8f9aaa}#'+PANEL_ID+' .value{overflow-wrap:anywhere;color:#e1e6ee}#'+PANEL_ID+' code{font:10px ui-monospace,monospace}#'+PANEL_ID+' a{color:#a9caff}#'+PANEL_ID+' .notice{padding:8px;border-radius:7px;background:#252b34;color:#f0c078;font-weight:650}#'+PANEL_ID+' .good{color:#83d6a0;font-weight:700}';
 document.head.appendChild(style);
 var env=branch==='main'?'PRODUCTION':'PREVIEW';
 var label=status==='LATEST VERSION'?'LATEST · YOU ARE UP TO DATE':status;
 var panel=document.createElement('div');panel.id=PANEL_ID;
 panel.innerHTML='<details><summary><span class="dot"></span><strong>'+esc(label)+'</strong><span style="color:#8994a3">⌃</span></summary><div class="body">'+
 '<div class="row"><span class="key">Version status</span><span class="value '+(status==='LATEST VERSION'?'good':'')+'">'+esc(status)+'</span></div>'+
 (status==='LATEST VERSION'?'<div class="good">This page matches the newest commit on this branch.</div>':'')+
 (newer?'<div class="notice">A newer code version exists on this branch. This deployment has not caught up yet, or you are viewing an older deployment URL.</div>':'')+
 (pageMismatch?'<div class="notice">This page was built from a different commit than this deployment. Reload the page.</div>':'')+
 (!verified?'<div class="notice">Latest version could not be confirmed. Check your connection and reopen this panel.</div>':'')+
 '<div class="row"><span class="key">Branch</span><span class="value">'+esc(branch)+'</span></div>'+
 '<div class="row"><span class="key">This deployment</span><span class="value"><code>'+esc(short(deployed))+'</code></span></div>'+
 '<div class="row"><span class="key">Latest branch code</span><span class="value"><code>'+esc(short(remote&&remote.commit))+'</code></span></div>'+
 '<div class="row"><span class="key">This page</span><span class="value"><code>'+esc(short(embedded))+'</code></span></div>'+
 '<div class="row"><span class="key">Environment</span><span class="value">'+esc(env)+'</span></div>'+
 '<div class="row"><span class="key">Deployment</span><span class="value">'+(info&&info.deploymentUrl?'<a href="'+esc(info.deploymentUrl)+'" target="_blank" rel="noopener">'+esc(info.deploymentUrl)+'</a>':'Unavailable')+'</span></div>'+
 '<div class="row"><span class="key">Built</span><span class="value">'+esc(info&&info.generatedAt||'Unavailable')+'</span></div>'+
 '</div></details>';
 document.body.appendChild(panel);
}
function start(){
 getJson('/build-info.json?check='+Date.now()).then(function(info){
  if(!info||!info.commit||!info.branch)throw new Error('Build metadata missing');
  return getJson('https://api.github.com/repos/'+REPO+'/branches/'+encodeURIComponent(info.branch),{Accept:'application/vnd.github+json'}).then(function(branch){
   mount(info,{commit:branch&&branch.commit&&branch.commit.sha});
  });
 }).catch(function(){
  getJson('/build-info.json?fallback='+Date.now()).then(function(info){mount(info,null);}).catch(function(){mount(null,null);});
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();