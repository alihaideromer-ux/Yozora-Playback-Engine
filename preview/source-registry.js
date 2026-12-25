(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.YozoraSourceRegistry=factory();
})(typeof window!=='undefined'?window:this,function(){
'use strict';
var builtins=[
{id:'cno-dorohedoro',name:'CNO · Dorohedoro S2',provider:'CNO',kind:'master',template:'https://beta.cno.to/hls/173172-dorohedoro-season-2/E{ep}/master.m3u8',vars:['ep'],notes:'Episode is a path segment. Example supplied: E0005.',status:'pattern'},
{id:'krussdomi-manifest',name:'Krussdomi · manifest',provider:'Krussdomi',kind:'master',template:'https://hls.krussdomi.com/manifest/6ac915db402141b0cbbdc619/master.m3u8',vars:[],notes:'Manifest ID appears fixed in the supplied sample; access may still be session-dependent.',status:'sample'},
{id:'vidcloud-token-a',name:'VidCloud · token manifest A',provider:'VidCloud',kind:'master',template:'https://vidcloud.sbs/stream/manifest.m3u8?t={token}',vars:['token'],notes:'Episode marker was embedded inside the opaque token. Requires a freshly issued token; do not reuse the sample token.',status:'token-required'},
{id:'anime-dunya-480',name:'Anime-Dunya · 480p',provider:'Anime-Dunya',kind:'media',template:'https://fs3c.anime-dunya.com/files/257c616225a7d5b53cc445a0be72620e/480p.m3u8',vars:[],notes:'Direct media playlist sample.',status:'sample'},
{id:'anime-dunya-master',name:'Anime-Dunya · master',provider:'Anime-Dunya',kind:'master',template:'https://fs3c.anime-dunya.com/files/257c616225a7d5b53cc445a0be72620e/master.m3u8',vars:[],notes:'Master playlist sample.',status:'sample'},
{id:'sprintcdn-vienna',name:'SprintCDN · Vienna edge',provider:'SprintCDN',kind:'master',template:'https://edge1-vienna-sprintcdn.owphbf24.com/hls2/04/11262/zd787jo1zkxp_h/master.m3u8?t={token}&s={signature}&e={expiry}&f={fileId}&srv={server}&asn={asn}&sp={speed}&p=0',vars:['token','signature','expiry','fileId','server','asn','speed'],notes:'Signed CDN URL. The other supplied hostname had a space/formatting ambiguity; this stores the cleaner hostname from item 15. Fresh signature fields required.',status:'token-required'},
{id:'megavid-cp',name:'MegaVid · cp HLS',provider:'MegaVid',kind:'media',template:'https://cp.megavid.buzz/hls/60fc{ep}b76-3aca-4e96-bb3f-d9c238d4be9d/playlist.m3u8',vars:['ep'],notes:'Episode marker is embedded in the playlist path.',status:'pattern'},
{id:'megavid-vid',name:'MegaVid · /vid token route',provider:'MegaVid',kind:'master',template:'https://megavid.buzz/vid/{token}/master.m3u8',vars:['token'],notes:'The sample token contains an episode marker internally. Requires a fresh provider token.',status:'token-required'},
{id:'anixo-api',name:'Anixo · API stream',provider:'Anixo',kind:'master',template:'https://anixo.buzz/api/stream/m3u8?t={token}',vars:['token'],notes:'Opaque API token from supplied sample; episode marker appears inside token.',status:'token-required'},
{id:'zangetsu-master',name:'Zangetsu · CDN master',provider:'Zangetsu',kind:'master',template:'https://cdn.zangetsu.cc/_v7/j584yAm2Hy_AC7rr/master.m3u8?t={token}',vars:['token'],notes:'Signed/tokenized query value; requires fresh token.',status:'token-required'},
{id:'nexabloom-master',name:'Nexabloom · anime master',provider:'Nexabloom',kind:'master',template:'https://fetch.nexabloom.top/anime/c81e728d9d4c2f636f067f89cc14862c/71ea7d5c5eadcdafb4f14b843ede738f/master.m3u8?token={token}',vars:['token'],notes:'Token is time-sensitive. Path IDs retained from supplied sample.',status:'token-required'},
{id:'echovideo-master',name:'EchoVideo · slug/episode',provider:'EchoVideo',kind:'master',template:'https://re-1.echovideo.to/{slug}/{ep}/master.m3u8',vars:['slug','ep'],notes:'Requires the provider-specific slug and episode value.',status:'pattern'},
{id:'dramahot-master',name:'DramaHot · HLS master',provider:'DramaHot',kind:'master',template:'https://hls.dramahot.top/p/scxqicy/v35slycw4f/k0zx814d9s/furmsoyv5gj4b6/master.m3u8',vars:[],notes:'Static-looking path sample; availability not yet tested.',status:'sample'},
{id:'vidcloud-token-b',name:'VidCloud · token manifest B',provider:'VidCloud',kind:'master',template:'https://vidcloud.sbs/stream/manifest.m3u8?t={token}',vars:['token'],notes:'Second distinct sample token family; stored separately as a source profile. Requires fresh token.',status:'token-required'}
];
function clone(value){return JSON.parse(JSON.stringify(value));}
function list(){return clone(builtins);}
function build(template,values){
 if(typeof template!=='string'||!template.trim())throw new Error('A URL template is required.');
 values=values||{};
 var url=template.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g,function(all,key){
  if(values[key]===undefined||String(values[key]).trim()==='')throw new Error('Missing value for {'+key+'}.');
  return String(values[key]).trim();
 });
 if(/\{[^{}]+\}/.test(url))throw new Error('The template still contains unresolved placeholders.');
 var parsed;try{parsed=new URL(url);}catch(e){throw new Error('Generated URL is invalid.');}
 if(parsed.protocol!=='https:'&&parsed.protocol!=='http:')throw new Error('Only HTTP(S) source URLs are allowed.');
 if(parsed.username||parsed.password)throw new Error('URLs containing embedded credentials are not allowed.');
 return parsed.href;
}
function placeholders(template){var found=[],m,re=/\{([A-Za-z][A-Za-z0-9_]*)\}/g;while((m=re.exec(template)))if(found.indexOf(m[1])<0)found.push(m[1]);return found;}
return {list:list,build:build,placeholders:placeholders};
});
