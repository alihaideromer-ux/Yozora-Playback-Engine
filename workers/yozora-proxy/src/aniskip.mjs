const API_BASE = "https://api.aniskip.com/v2";
const ANILIST_URL = "https://graphql.anilist.co";
const REQUEST_TIMEOUT_MS = 5000;
function positiveId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : 0;
}
async function fetchWithTimeout(fetchImpl, url, options = {}) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
  try { return await fetchImpl(url, { ...options, signal: controller ? controller.signal : undefined }); }
  finally { if (timer) clearTimeout(timer); }
}
async function resolveMalId(anilistId, fetchImpl) {
  const id = positiveId(anilistId);
  if (!id) return 0;
  const query = "query ($id:Int) { Media(id:$id,type:ANIME) { idMal } }";
  const response = await fetchWithTimeout(fetchImpl, ANILIST_URL, {
    method:"POST", headers:{"Content-Type":"application/json","Accept":"application/json"},
    body:JSON.stringify({query,variables:{id}})
  });
  if (!response.ok) return 0;
  const payload = await response.json();
  return positiveId(payload?.data?.Media?.idMal);
}
function intervalFrom(result) {
  const start=Number(result?.interval?.startTime),end=Number(result?.interval?.endTime);
  return Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end>start?{start,end}:null;
}
function choose(results,types) {
  for(const type of types) {
    const match=results.find(item=>String(item?.skipType||"").toLowerCase()===type);
    const interval=intervalFrom(match);
    if(interval)return interval;
  }
  return null;
}
export async function fetchAniSkipTimes({malId,anilistId,episode,fetchImpl=fetch}) {
  const episodeNumber=positiveId(episode);
  if(!episodeNumber)return {found:false,reason:"invalid_episode"};
  let resolvedMalId=positiveId(malId);
  if(!resolvedMalId&&positiveId(anilistId)) {
    try { resolvedMalId=await resolveMalId(anilistId,fetchImpl); } catch (_) { resolvedMalId=0; }
  }
  if(!resolvedMalId)return {found:false,reason:"mal_id_unavailable"};
  const url=new URL(API_BASE+"/skip-times/"+resolvedMalId+"/"+episodeNumber);
  ["op","ed","mixed-op","mixed-ed"].forEach(type=>url.searchParams.append("types",type));
  url.searchParams.set("episodeLength","0");
  const response=await fetchWithTimeout(fetchImpl,url.toString(),{method:"GET",headers:{"Accept":"application/json"}});
  if(!response.ok)throw new Error("AniSkip returned HTTP "+response.status);
  const payload=await response.json(),results=Array.isArray(payload?.results)?payload.results:[];
  const intro=choose(results,["op","mixed-op"]),outro=choose(results,["ed","mixed-ed"]);
  return {found:Boolean(payload?.found&&(intro||outro)),malId:resolvedMalId,intro,outro,resultCount:results.length,reason:payload?.found?undefined:"no_skip_times"};
}
export async function attachAniSkip(result,identity) {
  if(!result||result.available===false||result.found===false)return result;
  const rows=Array.isArray(result.sources)?result.sources:(result.source&&typeof result.source==="object"?[result.source]:[]);
  if(!rows.length)return result;
  let metadata;
  try { metadata=await fetchAniSkipTimes(identity); }
  catch(error) {
    return {...result,skipMetadata:{provider:"AniSkip",status:"unavailable",reason:String(error?.message||error).slice(0,160)}};
  }
  if(!metadata.found)return {...result,skipMetadata:{provider:"AniSkip",status:"not-found",reason:metadata.reason||"no_skip_times",malId:metadata.malId||null}};
  const merge=source=>({
    ...source,
    ...(!source.intro&&!source.intro_data&&!(source.skip_data||source.skipData)?.intro&&metadata.intro?{intro:metadata.intro}:{}),
    ...(!source.outro&&!source.outro_data&&!(source.skip_data||source.skipData)?.outro&&metadata.outro?{outro:metadata.outro}:{})
  });
  const sources=rows.map(merge);
  return {
    ...result,
    ...(Array.isArray(result.sources)?{sources}:{}),
    ...(result.source&&typeof result.source==="object"?{source:sources[0]}:{}),
    intro:result.intro||metadata.intro||undefined,
    outro:result.outro||metadata.outro||undefined,
    skipMetadata:{provider:"AniSkip",status:"found",malId:metadata.malId,intro:metadata.intro,outro:metadata.outro,resultCount:metadata.resultCount}
  };
}
