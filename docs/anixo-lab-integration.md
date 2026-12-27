# Anixo in Yozora HLS Lab

## Current integration boundary

Anixo is available in two Lab workflows:

- **Embed Explorer** builds the Anixo embed URL from an AniList/MAL ID and episode.
- **Source Registry** has the `anixo-api` HLS profile:
  `https://anixo.buzz/api/stream/m3u8?t={token}`

The HLS profile is marked `validated-staging`. The staging Worker successfully delivered playback, refreshes, and seeking in the manual browser validation. The default Anixo player did not expose quality controls, so quality switching is not verified.

## Manual HLS handoff

1. Open Embed Explorer from the HLS Lab.
2. Choose **Anixo**, set the title ID type, title ID, episode, and Sub/Dub track, then open the embed.
3. In the browser's Network panel, play the episode and locate the request to `/api/stream/m3u8?t=...`.
4. Copy only the value of the `t` query parameter. It is an episode-specific, temporary token; do not reuse a saved sample.
5. Open **Source Registry**, choose **Anixo · API stream**, paste the fresh value into **Fresh provider token**, then Generate URL.
6. Use **Inspect playlist** to inspect the manifest through the configured staging Worker, or **Play source** to load it through the Yozora Playback SDK.

## What is and is not automated

The Lab does not currently extract the token from the cross-origin Anixo embed. Browser same-origin protections prevent the parent Lab page from reading the embedded page's internal network activity. The token handoff is therefore manual. Do not add Anixo to the automatic provider failover chain until a supported resolver can obtain a fresh token without relying on cross-origin page access.

## Staging constraints

- Worker: `yozora-hls-proxy-staging`
- Allowed Anixo hosts are exact-match entries: `anixo.buzz` and `media2.anix.re`.
- Keep the exact-host policy; do not broaden it with wildcards.
- Do not deploy this integration to production as part of the Lab source-profile change.
