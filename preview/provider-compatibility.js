(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.YozoraProviderCompatibility=factory();
})(typeof window!=='undefined'?window:this,function(){
'use strict';
var classifications=[
 {id:'direct-hls',label:'Direct HLS',description:'Manifest and playback work without provider-specific request context.'},
 {id:'referer-hls',label:'Referer HLS',description:'The source requires a legitimate provider-page Referer.'},
 {id:'session-cookie-hls',label:'Session / cookie HLS',description:'Playback depends on a user-authorized browser session or cookies.'},
 {id:'embed-only',label:'Embed-only',description:'The supported route is an external provider iframe; media is not exposed as a verified direct HLS URL.'},
 {id:'unavailable-blocked',label:'Unavailable / blocked',description:'The source currently refuses access or cannot be reached through the tested supported route.'},
 {id:'not-tested',label:'Not tested',description:'Insufficient evidence to assign a compatibility result.'}
];
var providers=[
 {id:'aniembed',name:'AniEmbed',kind:'embed',host:'aniembed.se',idType:'AniList',route:'/e/{AniListID}/{episode}?lang={sub|dub}',notes:'AniList ID; external iframe.'},
 {id:'anipm',name:'AniPM',kind:'embed',host:'ani.pm',idType:'AniList or MAL',route:'/embed/{ani|mal}/{ID}/{episode}/{sub|dub|vostfr}',notes:'Supports AniList and MAL ID routes.'},
 {id:'anixo',name:'Anixo',kind:'embed',host:'anixo.buzz',idType:'AniList or MAL',route:'/embed/{ani|mal}/{ID}/{episode}?track={sub|dub}',notes:'Server selection may be provider-controlled.'},
 {id:'megavid',name:'MegaVid',kind:'embed',host:'megavid.buzz',idType:'AniList or MAL',route:'/{ani|mal}/{ID}/{episode}/{sub|dub}',notes:'Separate cp HLS/token URLs belong in Source Registry.'},
 {id:'vidcloud',name:'VidCloud',kind:'embed',host:'vidcloud.sbs',idType:'AniList or MAL',route:'/embed/{ani|mal}/{ID}/{episode}?track={sub|dub}',notes:'External iframe; playback remains provider-controlled.'},
 {id:'framextv',name:'FramexTV',kind:'embed',host:'framextv.xyz',idType:'AniList',route:'/embed/anime?id={AniListID}&type={tv|movie}&season={season}&episode={episode}&sub_type={sub|dub}',notes:'Movie routes omit season and episode parameters.'},
 {id:'supaplay',name:'SupaPlay',kind:'embed',host:'supaplay.fun',idType:'AniKoto episode embed ID',route:'/stream/s-2/{episodeEmbedID}/{sub|dub}',notes:'Requires episode embed ID; not an AniList/MAL catalogue ID.'},
 {id:'nexabloom',name:'Nexabloom HLS',kind:'hls',host:'fetch.nexabloom.top',idType:'Fresh provider token',route:'/anime/{pathID}/{episodeToken}/master.m3u8?token={freshToken}',notes:'A supplied sample returned upstream HTTP 403 through the staging Worker.'},
 {id:'krussdomi',name:'Krussdomi HLS',kind:'hls',host:'hls.krussdomi.com',idType:'Manifest ID',route:'/manifest/{manifestID}/master.m3u8',notes:'A supplied sample returned upstream HTTP 403 through the staging Worker.'}
];
var knownEvidence={
 nexabloom:{lastHttpStatus:403,lastTest:'staging-worker-smoke',note:'Upstream Cloudflare returned HTTP 403; not a confirmed dead URL.'},
 krussdomi:{lastHttpStatus:403,lastTest:'staging-worker-smoke',note:'Upstream Cloudflare returned HTTP 403; not a confirmed dead URL.'}
};
function clone(value){return JSON.parse(JSON.stringify(value));}
function list(){return clone(providers);}
function categories(){return clone(classifications);}
function classify(evidence){
 evidence=evidence||{};
 if(evidence.playback===true){
  if(evidence.session===true||evidence.cookies===true)return 'session-cookie-hls';
  if(evidence.referer===true)return 'referer-hls';
  return 'direct-hls';
 }
 if(evidence.manifest===true){
  if(evidence.session===true||evidence.cookies===true)return 'session-cookie-hls';
  if(evidence.referer===true)return 'referer-hls';
  return 'direct-hls';
 }
 if(evidence.embed===true)return 'embed-only';
 if(Number(evidence.status)===401||Number(evidence.status)===403||evidence.blocked===true)return 'unavailable-blocked';
 return 'not-tested';
}
function label(id){var found=classifications.find(function(item){return item.id===id;});return found?found.label:'Not tested';}
function validateRecord(record){
 if(!record||typeof record!=='object')throw new Error('A compatibility record is required.');
 if(!providers.some(function(item){return item.id===record.providerId;}))throw new Error('Unknown provider ID.');
 if(!classifications.some(function(item){return item.id===record.classification;}))throw new Error('Unknown compatibility classification.');
 return {providerId:record.providerId,classification:record.classification,checkedAt:record.checkedAt||null,source:record.source||'manual',evidence:record.evidence||{}};
}
return {list:list,categories:categories,classify:classify,label:label,validateRecord:validateRecord,knownEvidence:clone(knownEvidence)};
});
