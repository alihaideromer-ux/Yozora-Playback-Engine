(function(root){
'use strict';
if(!root||!root.document)return;
var targets={'source-registry.html':true,'provider-compatibility.html':true,'proxy-compatibility.html':true,'embed-adapter.html':true,'customization-studio.html':true};
function anchorFrom(target){
 while(target&&target!==document){
  if(String(target.tagName||'').toLowerCase()==='a')return target;
  target=target.parentNode;
 }
 return null;
}
document.addEventListener('click',function(event){
 var anchor=anchorFrom(event.target);
 if(!anchor||!anchor.href)return;
 var name=anchor.href.split(/[?#]/)[0].split('/').pop();
 if(!targets[name])return;
 try{
  if(typeof root.stxRepository!=='function'||typeof root.stxCurrentPlaylistId!=='function')return;
  var playlistId=root.stxCurrentPlaylistId(),workspaceId=document.getElementById('stxWorkspaceId');
  if(!playlistId||!workspaceId||!workspaceId.value)return;
  event.preventDefault();
  var target=new URL(anchor.href,root.location.href);
  target.searchParams.set('workspaceId',workspaceId.value.trim());
  target.searchParams.set('playlistId',playlistId);
  root.location.href=target.href;
 }catch(ignore){}
},true);
})(typeof window!=='undefined'?window:null);
