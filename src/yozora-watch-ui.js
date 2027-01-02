(function(root){
'use strict';
function element(doc,tag,className,text){
  var node=doc.createElement(tag);
  if(className)node.className=className;
  if(text!=null)node.textContent=String(text);
  return node;
}
function button(doc,label,className,action){
  var node=element(doc,'button',className,label);
  node.type='button';
  node.addEventListener('click',action);
  return node;
}
function WatchUI(runtime,options){
  this.runtime=runtime;this.options=options||{};this.doc=root.document;
  this.target=null;this.root=null;this.playerTarget=null;this.searchInput=null;
  this.resultsNode=null;this.providerSelect=null;this.statusNode=null;
  this.errorNode=null;this.resolveButton=null;this.busy=false;this.results=[];
  this.destroyed=false;this.listeners=[];this.actionControls=[];this.resultControls=[];this.operationSequence=0;this.contextGeneration=0;this.releaseInfo=null;this.versionPanel=null;this.versionSummary=null;this.versionDetails=null;
}
WatchUI.prototype.listen=function(node,name,handler){
  node.addEventListener(name,handler);this.listeners.push({node:node,name:name,handler:handler});
};
WatchUI.prototype.mount=function(target){
  if(!this.doc)throw new Error('A browser document is required for the Yozora Watch UI.');
  this.target=target;
  var doc=this.doc,rootNode=element(doc,'section','yz-watch');
  rootNode.setAttribute('aria-label','Yozora watch');
  var header=element(doc,'header','yz-watch__header');
  var heading=element(doc,'div','yz-watch__heading');
  var title=element(doc,'h1','yz-watch__title',this.runtime.context.media.title);
  var episodeLabel=this.runtime.context.media.episodeTitle||('Episode '+(this.runtime.context.media.episode||1));
  this.episodeNode=element(doc,'p','yz-watch__episode',episodeLabel);
  heading.appendChild(title);heading.appendChild(this.episodeNode);
  var nav=element(doc,'div','yz-watch__episode-nav');
  var previousButton=button(doc,'Previous','yz-watch__button yz-watch__button--quiet',this.navigate.bind(this,-1));this.actionControls.push(previousButton);nav.appendChild(previousButton);
  var episodeNextButton=button(doc,'Next','yz-watch__button yz-watch__button--quiet',this.navigate.bind(this,1));this.actionControls.push(episodeNextButton);nav.appendChild(episodeNextButton);
  header.appendChild(heading);header.appendChild(nav);rootNode.appendChild(header);

  this.versionPanel=element(doc,'details','yz-watch__version');
  this.versionSummary=element(doc,'summary','yz-watch__version-summary','Runtime v'+this.runtime.getRuntimeInfo().runtimeVersion+' · Direct');
  this.versionDetails=element(doc,'div','yz-watch__version-details');
  this.versionPanel.appendChild(this.versionSummary);this.versionPanel.appendChild(this.versionDetails);
  rootNode.appendChild(this.versionPanel);
  this.renderVersionInfo();

  var player=element(doc,'div','yz-watch__player');
  this.playerTarget=element(doc,'div','yz-watch__player-mount');
  player.appendChild(this.playerTarget);rootNode.appendChild(player);

  var toolbar=element(doc,'div','yz-watch__toolbar');
  var mode=element(doc,'div','yz-watch__mode');
  mode.setAttribute('role','group');mode.setAttribute('aria-label','Audio mode');
  this.subButton=button(doc,'Sub','yz-watch__button',this.changeMode.bind(this,'sub'));this.actionControls.push(this.subButton);
  this.dubButton=button(doc,'Dub','yz-watch__button',this.changeMode.bind(this,'dub'));this.actionControls.push(this.dubButton);
  mode.appendChild(this.subButton);mode.appendChild(this.dubButton);
  this.providerSelect=element(doc,'select','yz-watch__select');
  this.providerSelect.setAttribute('aria-label','Playback provider');
  var all=element(doc,'option','', 'Automatic provider');
  all.value='';this.providerSelect.appendChild(all);
  this.listen(this.providerSelect,'change',this.chooseProvider.bind(this));this.actionControls.push(this.providerSelect);
  toolbar.appendChild(mode);toolbar.appendChild(this.providerSelect);
  var nextButton=button(doc,'Try next source','yz-watch__button',this.nextProvider.bind(this));this.actionControls.push(nextButton);toolbar.appendChild(nextButton);
  var retryButton=button(doc,'Retry','yz-watch__button yz-watch__button--quiet',this.retry.bind(this));this.actionControls.push(retryButton);toolbar.appendChild(retryButton);
  rootNode.appendChild(toolbar);

  var discovery=element(doc,'section','yz-watch__discovery');
  var discoveryHeading=element(doc,'h2','yz-watch__section-title','Find the right title');
  var searchRow=element(doc,'form','yz-watch__search');
  this.searchInput=element(doc,'input','yz-watch__input');
  this.searchInput.type='search';this.searchInput.value=this.runtime.context.media.title;
  this.searchInput.placeholder='Search anime title';this.searchInput.setAttribute('aria-label','Search anime title');
  this.searchButton=element(doc,'button','yz-watch__button','Search');
  this.searchButton.type='submit';this.actionControls.push(this.searchButton);
  searchRow.appendChild(this.searchInput);searchRow.appendChild(this.searchButton);
  this.resultsNode=element(doc,'div','yz-watch__results');
  this.resultsNode.setAttribute('aria-live','polite');
  this.listen(searchRow,'submit',function(event){event.preventDefault();this.search();}.bind(this));
  discovery.appendChild(discoveryHeading);discovery.appendChild(searchRow);discovery.appendChild(this.resultsNode);
  rootNode.appendChild(discovery);

  this.statusNode=element(doc,'p','yz-watch__status','Ready');
  this.statusNode.setAttribute('role','status');this.statusNode.setAttribute('aria-live','polite');
  this.errorNode=element(doc,'p','yz-watch__error','');
  this.errorNode.setAttribute('role','alert');
  rootNode.appendChild(this.statusNode);rootNode.appendChild(this.errorNode);
  this.injectStyles();
  target.appendChild(rootNode);this.root=rootNode;
  this.renderMode();this.refreshProviders();
  return this;
};
WatchUI.prototype.injectStyles=function(){
  if(this.doc.getElementById('yozora-watch-ui-styles'))return;
  var style=element(this.doc,'style');style.id='yozora-watch-ui-styles';
  style.textContent='.yz-watch{--yz-bg:#111214;--yz-panel:#1a1c20;--yz-line:#303238;--yz-text:#f3f3f4;--yz-muted:#a5a7ad;width:100%;color:var(--yz-text);font:inherit;display:grid;gap:14px}.yz-watch *{box-sizing:border-box}.yz-watch__header,.yz-watch__toolbar,.yz-watch__episode-nav,.yz-watch__mode,.yz-watch__search{display:flex;align-items:center;gap:8px}.yz-watch__header{justify-content:space-between;gap:16px}.yz-watch__title{font-size:clamp(18px,2.5vw,24px);line-height:1.25;margin:0}.yz-watch__episode{margin:5px 0 0;color:var(--yz-muted);font-size:13px}.yz-watch__episode-nav{flex-shrink:0}.yz-watch__player{width:100%;overflow:hidden;border-radius:10px;background:#000}.yz-watch__player-mount{width:100%}.yz-watch__toolbar{flex-wrap:wrap}.yz-watch__mode{padding:3px;border:1px solid var(--yz-line);border-radius:8px}.yz-watch__button,.yz-watch__select,.yz-watch__input{min-height:38px;border:1px solid var(--yz-line);border-radius:7px;background:var(--yz-panel);color:var(--yz-text);padding:8px 12px;font:inherit;font-size:13px}.yz-watch__button{cursor:pointer}.yz-watch__button:hover{border-color:#777}.yz-watch__button:disabled{opacity:.5;cursor:wait}.yz-watch__button--active{background:#eee;color:#111;border-color:#eee}.yz-watch__button--quiet{background:transparent}.yz-watch__select{min-width:160px}.yz-watch__discovery{border:1px solid var(--yz-line);background:var(--yz-panel);border-radius:10px;padding:14px}.yz-watch__section-title{font-size:14px;margin:0 0 10px}.yz-watch__search{width:100%}.yz-watch__input{flex:1;min-width:0}.yz-watch__results{display:grid;gap:6px;margin-top:10px}.yz-watch__result{display:flex;justify-content:space-between;align-items:center;gap:12px;text-align:left;width:100%;padding:10px;border:1px solid var(--yz-line);border-radius:7px;background:transparent;color:inherit}.yz-watch__result small{color:var(--yz-muted)}.yz-watch__version{justify-self:start;max-width:100%;border:1px solid var(--yz-line);border-radius:8px;background:var(--yz-panel);font-size:12px;color:var(--yz-muted)}.yz-watch__version-summary{cursor:pointer;padding:7px 10px;color:var(--yz-text);list-style-position:inside}.yz-watch__version-details{display:grid;gap:7px;padding:0 10px 10px;min-width:min(340px,80vw)}.yz-watch__version-row{display:flex;justify-content:space-between;gap:16px}.yz-watch__version-label{color:var(--yz-muted)}.yz-watch__version-value{color:var(--yz-text);text-align:right;overflow-wrap:anywhere}.yz-watch__status,.yz-watch__error{font-size:12px;margin:0;color:var(--yz-muted);min-height:16px}.yz-watch__error{color:#ff9696}.yz-watch [hidden]{display:none!important}@media(max-width:560px){.yz-watch__header{align-items:flex-start;flex-direction:column}.yz-watch__toolbar{align-items:stretch}.yz-watch__select{flex:1}.yz-watch__search{flex-wrap:wrap}.yz-watch__input{flex-basis:100%}}';
  this.doc.head.appendChild(style);
};
WatchUI.prototype.setReleaseInfo=function(info){this.releaseInfo=info||null;this.renderVersionInfo();};
WatchUI.prototype.renderVersionInfo=function(){
  if(!this.versionSummary||!this.versionDetails)return;
  var runtime=this.runtime.getRuntimeInfo(),release=this.releaseInfo;
  var version=release&&release.version||runtime.runtimeVersion;
  var channel=release&&release.channel||'Direct';
  this.versionSummary.textContent='Runtime v'+version+' · '+channel;
  while(this.versionDetails.firstChild)this.versionDetails.removeChild(this.versionDetails.firstChild);
  var host=runtime.hostContractVersion;
  var hostRange=release&&release.hostContract;
  var hostSupported=!hostRange||host>=Number(hostRange.min)&&host<=Number(hostRange.max);
  var engineVersion=release&&release.engineVersion||'Not reported';
  var engineRange=release&&release.engineCompatibility||runtime.engineCompatibility;
  var engineRangeText=engineRange.min+' to <'+engineRange.maxExclusive;
  var rows=[
    ['Runtime version',version],
    ['Release channel',channel],
    ['Host contract','v'+host+' · '+(hostSupported?'compatible':'incompatible')],
    ['Engine version',engineVersion],
    ['Engine compatibility',engineRangeText],
    ['Release status',release?(release.fallbackUsed?'Last-known-good fallback':'Active release'):'Not release-managed'],
    ['Loader',release?'v'+release.loaderVersion:'Direct script integration']
  ];
  rows.forEach(function(pair){
    var row=element(this.doc,'div','yz-watch__version-row');
    row.appendChild(element(this.doc,'span','yz-watch__version-label',pair[0]));
    row.appendChild(element(this.doc,'span','yz-watch__version-value',pair[1]));
    this.versionDetails.appendChild(row);
  },this);
};
WatchUI.prototype.renderMode=function(){
  var mode=this.runtime.context.playback.mode;
  this.subButton.className='yz-watch__button'+(mode==='sub'?' yz-watch__button--active':'');
  this.dubButton.className='yz-watch__button'+(mode==='dub'?' yz-watch__button--active':'');
  this.subButton.setAttribute('aria-pressed',mode==='sub'?'true':'false');
  this.dubButton.setAttribute('aria-pressed',mode==='dub'?'true':'false');
};
WatchUI.prototype.refreshProviders=function(){
  if(!this.providerSelect||!this.runtime.stream)return;
  var selected=this.providerSelect.value,providers=[];
  try{providers=this.runtime.getProviderOptions();}catch(ignore){}
  while(this.providerSelect.firstChild)this.providerSelect.removeChild(this.providerSelect.firstChild);
  var automatic=element(this.doc,'option','','Automatic provider');automatic.value='';this.providerSelect.appendChild(automatic);
  providers.forEach(function(name){
    var option=element(this.doc,'option','',name);option.value=name;this.providerSelect.appendChild(option);
  },this);
  this.providerSelect.value=providers.indexOf(selected)>=0?selected:'';
};
WatchUI.prototype.renderResults=function(items){
  this.actionControls=this.actionControls.filter(function(control){return this.resultControls.indexOf(control)<0;},this);
  this.resultControls=[];
  this.results=Array.isArray(items)?items.slice():[];
  while(this.resultsNode.firstChild)this.resultsNode.removeChild(this.resultsNode.firstChild);
  if(!this.results.length){
    this.resultsNode.appendChild(element(this.doc,'p','yz-watch__status','No title matches yet. Search to discover available catalogue entries.'));
    return;
  }
  this.results.forEach(function(item,index){
    var row=element(this.doc,'div','yz-watch__result');
    var details=element(this.doc,'span','',item.title);
    var meta=[item.provider,item.year,item.format].filter(Boolean).join(' · ');
    var info=element(this.doc,'small','',meta||'Title match');
    var select=button(this.doc,'Use title','yz-watch__button',function(){this.selectResult(index);}.bind(this));this.resultControls.push(select);this.actionControls.push(select);select.disabled=this.busy;
    row.appendChild(details);row.appendChild(info);row.appendChild(select);this.resultsNode.appendChild(row);
  },this);
};
WatchUI.prototype.setStatus=function(message,kind){
  if(this.statusNode){this.statusNode.textContent=message||'Ready';this.statusNode.setAttribute('data-state',kind||'');}
};
WatchUI.prototype.setError=function(message){if(this.errorNode)this.errorNode.textContent=message||'';};
WatchUI.prototype.setBusy=function(value){
  this.busy=!!value;
  this.actionControls.forEach(function(control){control.disabled=this.busy;},this);
  if(this.searchInput)this.searchInput.disabled=this.busy;
};
WatchUI.prototype.run=function(action){
  var self=this,operation=++this.operationSequence,contextGeneration=this.contextGeneration;
  function current(){return !self.destroyed&&operation===self.operationSequence&&contextGeneration===self.contextGeneration;}
  this.setBusy(true);this.setError('');
  return Promise.resolve().then(function(){return current()?action(current):null;})
    .catch(function(error){if(current())self.setError(error&&error.message||String(error));})
    .finally(function(){if(current()){self.setBusy(false);self.refreshProviders();}});
};
WatchUI.prototype.search=function(){
  var query=this.searchInput.value.trim(),self=this;
  this.setStatus('Discovering title · resolving playback automatically…');
  return this.run(function(current){return self.runtime.play(query).then(function(result){
    if(!current())return;
    self.renderResults(result.results);
    if(result.needsSelection)self.setStatus(result.results.length+' possible title match(es) · choose the correct identity to continue.');
    else if(result.provider)self.setStatus('Source ready · '+result.provider);
    else if(result.error)self.setStatus('Automatic playback could not complete.');
    else if(result.stale)self.setStatus('Playback request superseded.');
    else self.setStatus('Title discovery finished · no confident match found.');
  });});
};
WatchUI.prototype.selectResult=function(index){
  var self=this;
  return this.run(function(current){
    var selected=self.runtime.selectResult(index);
    if(!current())return;
    self.setStatus('Matched '+selected.title+' · resolving episode…');
    return self.runtime.resolve().then(function(result){
      if(!current())return;
      self.setStatus(result.provider?'Source ready · '+result.provider:'Provider resolution finished');
    });
  });
};
WatchUI.prototype.changeMode=function(mode){
  var self=this;
  return this.run(function(){
    self.runtime.setMode(mode);self.renderMode();
    if(self.runtime.selected)return self.runtime.resolve();
  });
};
WatchUI.prototype.chooseProvider=function(){
  var provider=this.providerSelect.value,self=this;
  if(!provider)return;
  this.run(function(){self.setStatus('Trying '+provider+'…');return self.runtime.resolveProvider(provider);});
};
WatchUI.prototype.nextProvider=function(){
  var self=this;this.setStatus('Trying the next available provider…');
  return this.run(function(){return self.runtime.resolveNextProvider();});
};
WatchUI.prototype.retry=function(){
  var self=this;this.setStatus('Retrying current provider…');
  return this.run(function(){return self.runtime.retryLookup();});
};
WatchUI.prototype.navigate=function(direction){
  this.runtime.requestEpisodeNavigation(direction);
};
WatchUI.prototype.updateContext=function(context){
  this.contextGeneration++;this.operationSequence++;
  this.setBusy(false);
  var media=context.media||{};
  var title=this.root.querySelector('.yz-watch__title');
  if(title)title.textContent=media.title||'';
  if(this.episodeNode)this.episodeNode.textContent=media.episodeTitle||('Episode '+(media.episode||1));
  this.searchInput.value=media.title||'';
  this.renderMode();this.refreshProviders();this.renderResults([]);
  this.setStatus('Ready');this.setError('');
};
WatchUI.prototype.destroy=function(){
  if(this.destroyed)return;this.destroyed=true;this.contextGeneration++;this.operationSequence++;
  this.listeners.forEach(function(item){item.node.removeEventListener(item.name,item.handler);});
  this.listeners=[];this.actionControls=[];this.resultControls=[];if(this.root&&this.root.parentNode)this.root.parentNode.removeChild(this.root);
  this.root=null;this.target=null;this.playerTarget=null;
};
root.YozoraWatchUI=WatchUI;
})(typeof window!=='undefined'?window:this);
