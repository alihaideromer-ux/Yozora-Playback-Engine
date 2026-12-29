(function(){
'use strict';
var PANEL_ID='yozora-build-identity';
function esc(value){return String(value==null?'':value).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function short(value){return value?String(value).slice(0,8):'unknown';}
function mount(info){
 if(document.getElementById(PANEL_ID))return;
 var embedded=(document.querySelector('meta[name="yozora-build-commit"]')||{}).content||'';
 var stale=!!(info&&embedded&&info.commit&&embedded!==info.commit);
 var current=!!(info&&info.commit&&!stale);
 var status=!info?'UNVERIFIED':stale?'STALE PAGE':'CURRENT';
 var tone=current?'#83d6a0':'#e4b36b';
 var style=document.createElement('style');
 style.textContent='#'+PANEL_ID+'{position:fixed;z-index:99999;right:12px;bottom:12px;font:11px/1.45 Inter,system-ui,sans-serif;color:#e8ebf1}#'+PANEL_ID+' details{background:#11151c;border:1px solid #343c49;border-radius:10px;box-shadow:0 8px 28px #0009;max-width:min(340px,calc(100vw - 24px))}#'+PANEL_ID+' summary{cursor:pointer;list-style:none;padding:8px 10px;display:flex;align-items:center;gap:8px;white-space:nowrap}#'+PANEL_ID+' summary::-webkit-details-marker{display:none}#'+PANEL_ID+' .dot{width:7px;height:7px;border-radius:50%;background:'+tone+';flex:none}#'+PANEL_ID+' .body{border-top:1px solid #2b323d;padding:10px 12px;display:grid;gap:7px}#'+PANEL_ID+' .row{display:grid;grid-template-columns:78px minmax(0,1fr);gap:8px}#'+PANEL_ID+' .key{color:#8f9aaa}#'+PANEL_ID+' .value{overflow-wrap:anywhere;color:#e1e6ee}#'+PANEL_ID+' code{font:10px ui-monospace,monospace}#'+PANEL_ID+' a{color:#a9caff}#'+PANEL_ID+' .warning{color:#f0c078;font-weight:700}';
 document.head.appendChild(style);
 var branch=info&&info.branch||'unknown',commit=info&&info.commit||'',url=info&&info.deploymentUrl||'';
 var env=branch==='main'?'PRODUCTION':'PREVIEW';
 var panel=document.createElement('div');panel.id=PANEL_ID;
 panel.innerHTML='<details><summary><span class="dot"></span><strong>'+(stale?'STALE PAGE':'BUILD '+esc(short(commit).toUpperCase()))+'</strong><span style="color:#8994a3">· '+esc(env)+'</span><span style="color:#8994a3">⌃</span></summary><div class="body">'+
 '<div class="row"><span class="key">Status</span><span class="value '+(stale?'warning':'')+'">'+status+'</span></div>'+
 '<div class="row"><span class="key">Branch</span><span class="value">'+esc(branch)+'</span></div>'+
 '<div class="row"><span class="key">Live build</span><span class="value"><code>'+esc(commit||'Unavailable')+'</code></span></div>'+
 '<div class="row"><span class="key">Page build</span><span class="value"><code>'+esc(embedded||'Stamp missing')+'</code></span></div>'+
 '<div class="row"><span class="key">Page</span><span class="value">'+esc(document.title||location.pathname)+'</span></div>'+
 '<div class="row"><span class="key">Deployment</span><span class="value">'+(url?'<a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(url)+'</a>':'Unavailable')+'</span></div>'+
 '<div class="row"><span class="key">Built</span><span class="value">'+esc(info&&info.generatedAt||'Unavailable')+'</span></div>'+
 (stale?'<div class="warning">This page HTML is from a different build. Reload this page to load the current version.</div>':'')+
 '</div></details>';
 document.body.appendChild(panel);
}
function start(){
 fetch('/build-info.json?check='+Date.now(),{cache:'no-store',credentials:'same-origin'})
 .then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();})
 .then(function(info){mount(info&&info.commit?info:null);})
 .catch(function(){mount(null);});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();