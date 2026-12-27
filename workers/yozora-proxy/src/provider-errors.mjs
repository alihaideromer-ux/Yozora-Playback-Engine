/**
 * Compact, consistent provider failure metadata for Worker routes.
 * Preserve explicit adapter stages and infer a useful category when an
 * adapter throws an unannotated extraction or transport error.
 */
export function describeProviderError(provider, error) {
  const message = String(error?.message || error || "Provider failed").slice(0, 240);
  const status = Number(error?.status || error?.statusCode) || 502;
  let stage = String(error?.stage || error?.providerStage || "").trim();
  if (!stage) {
    if (/source validation|invalid_source_url|unsupported_or_unknown_media_type/i.test(message)) stage = "source_validation";
    else if (/json|parse|extract|malformed|unexpected token|stream object|episode data/i.test(message)) stage = "extraction";
    else if (/http \d{3}|fetch|network|timed out|timeout|connection/i.test(message)) stage = "upstream_request";
    else if (/episode|title|not found|no playable|mapping/i.test(message)) stage = "episode_resolution";
    else stage = "provider_resolution";
  }
  return {
    provider,
    error: message,
    status,
    stage,
    ...(error?.diagnostics ? { diagnostics: error.diagnostics } : {})
  };
}
