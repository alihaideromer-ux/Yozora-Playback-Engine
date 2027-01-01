(function(root){
'use strict';
var VERSION='1.1.0';
function fail(message){throw new Error('Yozora Runtime Loader: '+message);}
function absolute(value,base){
  var url;
  try{url=new URL(String(value||''),base);}catch(error){fail('Invalid URL in release metadata.');}
  if(url.protocol!=='https:'||url.username||url.password)fail('Only credential-free HTTPS URLs are permitted.');
  return url;
}
function sameOrigin(url,origin){
  if(url.origin!==origin)fail('Runtime assets must be served from the manifest origin.');
  return url;
}
function fetchJson(url){
  return root.fetch(url.href,{method:'GET',cache:'no-store',credentials:'omit',redirect:'error'}).then(function(response){
    if(!response||!response.ok)throw new Error('HTTP '+(response&&response.status||0));
    return response.json();
  });
}
function validEngineConfig(engine,channel){
  if(!engine||typeof engine!=='object')return null;
  var url=absolute(engine.workerBase,root.location&&root.location.href||'https://localhost/');
  if(url.pathname!=='/'||url.search||url.hash)fail('Yozora Worker base must be an origin without a path, query or fragment.');
  var allowed=/^(?:yozora-hls-proxy-staging|yozora-hls-proxy|multi-provider-title-discovery-v1-yozora-hls-proxy)\.[a-z0-9-]+\.workers\.dev$/i;
  if(!allowed.test(url.hostname))fail('Channel manifest contains an unapproved Yozora Worker host.');
  if(channel==='staging'&&url.hostname.indexOf('yozora-hls-proxy-staging.')!==0)fail('Staging channel must use the staging Yozora Proxy Worker.');
  if(channel==='stable'&&url.hostname.indexOf('yozora-hls-proxy-staging.')===0)fail('Stable channel cannot use the staging Yozora Proxy Worker.');
  var proxyPath=String(engine.proxyPath||'/proxy/stream');
  if(proxyPath!=='/proxy/stream')fail('Unsupported Yozora Proxy path in channel manifest.');
  return {workerBase:url.origin,proxyBase:url.origin+proxyPath};
}
function validPointer(pointer,channel){
  if(!pointer||pointer.manifestVersion!==1||pointer.channel!==channel||!pointer.active)fail('Invalid channel manifest.');
  [pointer.active,pointer.fallback].forEach(function(item){
    if(!item)return;
    if(!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(String(item.version||''))||typeof item.manifest!=='string')fail('Invalid release pointer.');
  });
  if(pointer.fallback&&pointer.fallback.version===pointer.active.version)fail('Fallback must be a different release.');
  if(!pointer.engine)fail('Channel manifest must define Yozora Worker configuration.');
  validEngineConfig(pointer.engine,channel);
}
function compare(a,b){
  var aa=String(a).split(/[.-]/),bb=String(b).split(/[.-]/);
  for(var i=0;i<3;i++){var x=Number(aa[i]||0),y=Number(bb[i]||0);if(x!==y)return x<y?-1:1;}
  var apre=aa[3],bpre=bb[3];
  if(apre===bpre)return 0;if(apre==null)return 1;if(bpre==null)return -1;
  return apre<bpre?-1:apre>bpre?1:0;
}
function compatible(manifest,context){
  if(!manifest||manifest.manifestVersion!==1||!manifest.runtime||!manifest.hostContract||!manifest.engineCompatibility||!Array.isArray(manifest.assets))fail('Invalid release manifest.');
  var contract=Number(context&&context.contractVersion);
  if(!isFinite(contract)||contract<Number(manifest.hostContract.min)||contract>Number(manifest.hostContract.max))fail('Host contract is not supported by this Runtime release.');
  var engine=String(manifest.engineVersion||'');
  if(!/^\d+\.\d+\.\d+/.test(engine))fail('Release manifest has no valid Engine version.');
  if(compare(engine,manifest.engineCompatibility.min)<0)fail('Release Engine version is below the supported range.');
  if(manifest.engineCompatibility.maxExclusive&&compare(engine,manifest.engineCompatibility.maxExclusive)>=0)fail('Release Engine version is above the supported range.');
  if(manifest.runtime.version!==manifest.version)fail('Runtime version metadata does not match.');
}
function appendStyle(doc,asset){
  return new Promise(function(resolve,reject){
    var node=doc.createElement('link');node.rel='stylesheet';node.href=asset.url;node.integrity=asset.integrity;node.crossOrigin='anonymous';node.referrerPolicy='no-referrer';
    node.onload=function(){resolve(node);};node.onerror=function(){if(node.parentNode)node.parentNode.removeChild(node);reject(new Error('Runtime stylesheet integrity/load failure.'));};
    doc.head.appendChild(node);
  });
}
function appendScript(doc,asset){
  return new Promise(function(resolve,reject){
    var node=doc.createElement('script');node.src=asset.url;node.async=false;node.integrity=asset.integrity;node.crossOrigin='anonymous';node.referrerPolicy='no-referrer';
    node.onload=function(){resolve(node);};node.onerror=function(){if(node.parentNode)node.parentNode.removeChild(node);reject(new Error('Runtime script integrity/load failure: '+asset.name));};
    doc.head.appendChild(node);
  });
}
function removeNodes(nodes){nodes.forEach(function(node){try{if(node&&node.parentNode)node.parentNode.removeChild(node);}catch(ignore){}});}
function clearTarget(target){
  while(target&&target.firstChild)target.removeChild(target.firstChild);
}
function loadRelease(options,manifestUrl,expectedVersion,fallbackUsed){
  var origin=manifestUrl.origin,loaded=[];
  return fetchJson(manifestUrl).then(function(manifest){
    compatible(manifest,options.context);
    if(expectedVersion&&manifest.version!==expectedVersion)fail('Release pointer and manifest versions differ.');
    var assets=manifest.assets.slice().sort(function(a,b){return Number(a.order)-Number(b.order);});
    if(!assets.length)fail('Release has no assets.');
    var styleAssets=assets.filter(function(asset){return asset.type==='style';});
    var scriptAssets=assets.filter(function(asset){return asset.type==='script';});
    if(!scriptAssets.length||assets.length!==styleAssets.length+scriptAssets.length)fail('Release asset types are invalid.');
    assets.forEach(function(asset){
      if(typeof asset.path!=='string'||!/^sha384-[A-Za-z0-9+/=]+$/.test(String(asset.integrity||'')))fail('Release asset integrity metadata is invalid.');
      var url=sameOrigin(absolute(asset.path,manifestUrl.href),origin);
      if(url.pathname.indexOf('/releases/'+manifest.version+'/assets/')!==0)fail('Release asset path is outside its immutable version directory.');
      if(url.search||url.hash)fail('Release asset URLs cannot include query strings or fragments.');
      asset.url=url.href;
    });
    var chain=Promise.resolve();
    styleAssets.forEach(function(asset){chain=chain.then(function(){return appendStyle(root.document,asset).then(function(node){loaded.push(node);});});});
    scriptAssets.forEach(function(asset){chain=chain.then(function(){return appendScript(root.document,asset).then(function(node){loaded.push(node);});});});
    var entryFound=assets.some(function(asset){return asset.type==='script'&&asset.path===manifest.runtime.entry;});
    var styleFound=assets.some(function(asset){return asset.type==='style'&&asset.path===manifest.runtime.style;});
    if(!entryFound||!styleFound)fail('Release entry/style pointers do not match the integrity-protected asset list.');
    return chain.then(function(){
      if(!root.YozoraWatchRuntime||typeof root.YozoraWatchRuntime.mount!=='function')fail('Runtime entry did not register its public API.');
      return root.YozoraWatchRuntime.mount(options).then(function(runtime){
        var releaseInfo={version:manifest.version,channel:options.channel,engineVersion:manifest.engineVersion,
          hostContract:manifest.hostContract,engineCompatibility:manifest.engineCompatibility,
          fallbackUsed:!!fallbackUsed,loaderVersion:VERSION};
        if(typeof runtime.setReleaseInfo==='function')runtime.setReleaseInfo(releaseInfo);
        else runtime.releaseInfo=releaseInfo;
        return runtime;
      });
    }).catch(function(error){removeNodes(loaded);clearTarget(options.target);throw error;});
  });
}
function storageKey(channel,origin){return 'yozora-watch-runtime:'+channel+':'+origin;}
function readCachedPointer(channel,origin){
  try{var raw=root.localStorage&&root.localStorage.getItem(storageKey(channel,origin));if(raw)return JSON.parse(raw);}catch(ignore){}
  return null;
}
function writeCachedPointer(channel,origin,pointer){
  try{if(root.localStorage)root.localStorage.setItem(storageKey(channel,origin),JSON.stringify(pointer));}catch(ignore){}
}
function mount(options){
  options=options||{};
  if(!root.document||!options.target) return Promise.reject(new Error('Yozora Runtime Loader requires a browser document and target.'));
  if(typeof root.fetch!=='function')return Promise.reject(new Error('Yozora Runtime Loader requires fetch support.'));
  var channel=options.channel||'stable';
  if(channel!=='stable'&&channel!=='staging')return Promise.reject(new Error('Yozora Runtime Loader channel must be stable or staging.'));
  var pointerUrl;
  try{pointerUrl=absolute(options.manifestUrl,root.location&&root.location.href||'https://localhost/');}catch(error){return Promise.reject(error);}
  var attempted=[];
  return fetchJson(pointerUrl).catch(function(networkError){
    var cached=readCachedPointer(channel,pointerUrl.origin);
    if(!cached)throw networkError;
    return cached;
  }).then(function(pointer){
    try{validPointer(pointer,channel);}catch(pointerError){
      var cached=readCachedPointer(channel,pointerUrl.origin);
      if(!cached)throw pointerError;
      validPointer(cached,channel);pointer=cached;
    }
    var activeUrl=sameOrigin(absolute(pointer.active.manifest,pointerUrl.href),pointerUrl.origin);
    var releaseOptions={};
    Object.keys(options).forEach(function(key){releaseOptions[key]=options[key];});
    var channelEngine=pointer.engine?validEngineConfig(pointer.engine,channel):null;
    if(channelEngine){releaseOptions.workerBase=channelEngine.workerBase;releaseOptions.proxyBase=channelEngine.proxyBase;}
    attempted.push(pointer.active.version);
    return loadRelease(releaseOptions,activeUrl,pointer.active.version,false).then(function(runtime){
      writeCachedPointer(channel,pointerUrl.origin,pointer);return runtime;
    }).catch(function(activeError){
      if(!pointer.fallback||attempted.indexOf(pointer.fallback.version)>=0)throw activeError;
      var fallbackUrl=sameOrigin(absolute(pointer.fallback.manifest,pointerUrl.href),pointerUrl.origin);
      return loadRelease(releaseOptions,fallbackUrl,pointer.fallback.version,true).then(function(runtime){
        writeCachedPointer(channel,pointerUrl.origin,pointer);return runtime;
      }).catch(function(fallbackError){
        throw new Error('Active Runtime and last-known-good fallback both failed. Active: '+activeError.message+' Fallback: '+fallbackError.message);
      });
    });
  });
}
root.YozoraWatchRuntimeLoader={version:VERSION,mount:mount};
})(typeof window!=='undefined'?window:this);
