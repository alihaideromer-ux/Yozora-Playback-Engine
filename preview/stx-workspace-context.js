(function(root,factory){
'use strict';
var api=factory();
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.STXWorkspaceContext=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
'use strict';
function readIds(search){
 var params=new URLSearchParams(String(search||''));
 return {workspaceId:params.get('workspaceId')||'',playlistId:params.get('playlistId')||''};
}
function addIds(url,context){
 var parsed=new URL(url,typeof location!=='undefined'?location.href:'https://yozora.invalid/');
 if(context&&context.workspaceId)parsed.searchParams.set('workspaceId',context.workspaceId);
 if(context&&context.playlistId)parsed.searchParams.set('playlistId',context.playlistId);
 return parsed.pathname+parsed.search+parsed.hash;
}
function resolve(repository,ids){
 ids=ids||{};
 if(!repository||typeof repository.openWorkspace!=='function')return Promise.reject(new TypeError('STX workspace repository is unavailable.'));
 if(!ids.workspaceId&&!ids.playlistId)return Promise.resolve({active:false,workspace:null,playlist:null,records:[]});
 if(!ids.workspaceId||!ids.playlistId)return Promise.reject(new Error('Workspace context is incomplete. Return to HLS Lab and select a playlist.'));
 return repository.openWorkspace(ids.workspaceId).then(function(opened){
  var playlist=(opened.playlists||[]).filter(function(item){return item.id===ids.playlistId;})[0];
  if(!playlist||playlist.data.workspaceId!==opened.workspace.id)throw new Error('The selected playlist does not belong to this workspace. Context was rejected.');
  return {active:true,workspace:opened.workspace,playlist:playlist,records:opened.records||[]};
 });
}
function createEvent(context,kind,payload,contracts,moduleName,correlationId){
 if(!context||!context.active)throw new Error('Select a valid STX workspace and playlist before recording this module activity.');
 var event=contracts.createEvent(kind,payload||{},{
  producer:{runtime:'browser',module:moduleName||'stx-workspace-context',version:'1'},
  workspaceId:context.workspace.id,playlistId:context.playlist.id,
  correlationId:correlationId||contracts.createId('cor')
 });
 return event;
}
function appendEvent(repository,context,kind,payload,contracts,moduleName,correlationId){
 var event=createEvent(context,kind,payload,contracts,moduleName,correlationId);
 return repository.appendEvent(event);
}
function mountBanner(host,context){
 if(!host)return;
 host.textContent='';
 var banner=document.createElement('section');
 banner.style.cssText='margin:12px 0;padding:12px 14px;border:1px solid #3a414d;border-radius:10px;background:#10151d;color:#dce1e9;font:11px/1.5 system-ui,sans-serif;';
 var title=document.createElement('strong');
 var detail=document.createElement('div');
 detail.style.cssText='margin-top:4px;color:#aab2bf;overflow-wrap:anywhere;';
 var link=document.createElement('a');
 link.href=addIds('./index.html',context);
 link.textContent='← Back to HLS Lab';
 link.style.cssText='display:inline-block;margin-top:7px;color:#e1e5ec;';
 if(context&&context.active){
  title.textContent='STX workspace connected';
  detail.textContent=(context.workspace.data.title||'Workspace')+' · '+(context.playlist.data.title||'Playlist')+' · '+context.workspace.id+' / '+context.playlist.id;
 }else{
  title.textContent='No STX workspace selected';
  detail.textContent='Open this tool from HLS Lab after selecting a workspace playlist to attach module activity to its investigation timeline.';
  link.href='./index.html';
 }
 banner.appendChild(title);banner.appendChild(detail);banner.appendChild(link);host.appendChild(banner);
}
function boot(options){
 options=options||{};
 if(!options.contracts||!options.repositoryFactory)return Promise.reject(new TypeError('STX contracts and repository factory are required.'));
 var ids=readIds(options.search!==undefined?options.search:(typeof location!=='undefined'?location.search:''));
 var repository=options.repositoryFactory();
 return resolve(repository,ids).then(function(context){
  if(options.banner)mountBanner(options.banner,context);
  return {ids:ids,context:context,repository:repository,record:function(kind,payload,moduleName,correlationId){
   return appendEvent(repository,context,kind,payload,options.contracts,moduleName,correlationId);
  }};
 });
}
return {readIds:readIds,addIds:addIds,resolve:resolve,createEvent:createEvent,appendEvent:appendEvent,mountBanner:mountBanner,boot:boot};
});
