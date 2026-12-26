(function(root,factory){
'use strict';
if(typeof module==='object'&&module.exports)module.exports=factory();
else root.YozoraEmbedExplorer=factory();
})(typeof window!=='undefined'?window:this,function(){
'use strict';
var hosts={aniembed:'aniembed.se',anipm:'ani.pm',anixo:'anixo.buzz',megavid:'megavid.buzz',vidcloud:'vidcloud.sbs',framextv:'framextv.xyz',supaplay:'supaplay.fun'};
function build(options){
 options=options||{};
 var provider=String(options.provider||''),id=String(options.id||'').trim(),episode=Math.max(1,Number(options.episode)||1),season=Math.max(1,Number(options.season)||1),track=options.track==='dub'?'dub':'sub',route=options.route==='mal'?'mal':'ani',mediaType=options.mediaType==='movie'?'movie':'tv',url;
 if(!hosts[provider])throw new Error('Unknown AniVerse provider.');
 if(!id)throw new Error('An ID is required for this provider.');
 if(provider==='supaplay'){
  if(!/^[A-Za-z0-9_-]+$/.test(id))throw new Error('SupaPlay requires an episode embed ID.');
  url='https://supaplay.fun/stream/s-2/'+encodeURIComponent(id)+'/'+track;
 }else{
  if(!/^\d+$/.test(id))throw new Error('This provider requires a numeric anime ID.');
  if(provider==='aniembed'){
   if(route!=='ani')throw new Error('AniEmbed uses AniList IDs.');
   url='https://aniembed.se/e/'+encodeURIComponent(id)+'/'+episode+'?lang='+track;
  } else if (provider === 'anipm') {
   url='https://ani.pm/embed/'+route+'/'+encodeURIComponent(id)+'/'+episode+'/'+track;
  } else if (provider === 'anixo') {
   url='https://anixo.buzz/embed/'+route+'/'+encodeURIComponent(id)+'/'+episode+'?track='+track+'&autoSkipIntro=1&autoSkipOutro=1';
  } else if (provider === 'megavid') {
   url='https://megavid.buzz/'+route+'/'+encodeURIComponent(id)+'/'+episode+'/'+track;
  } else if (provider === 'vidcloud') {
   url='https://vidcloud.sbs/embed/'+route+'/'+encodeURIComponent(id)+'/'+episode+'?track='+track+'&autoSkip=1&autoPlay=1&autoNext=1';
  } else if (provider === 'framextv') {
   if(route!=='ani')throw new Error('FramexTV uses AniList IDs.');
   var params=new URLSearchParams({id:id,type:mediaType,sub_type:track});
   if(mediaType!=='movie'){params.set('season',String(season));params.set('episode',String(episode));}
   url='https://framextv.xyz/embed/anime?'+params.toString();
  }
 }
 return {provider:provider,url:url,host:hosts[provider],kind:'iframe'};
}
return {providers:hosts,build:build};
});
