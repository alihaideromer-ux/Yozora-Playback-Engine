# Yozora Browser Bridge — feasibility POC 0.1

A small Chrome Manifest V3 extension that passively records candidate `.m3u8` request URLs from browser tabs and lets the user copy a selected URL into Yozora HLS Lab.

## Scope

- Observes HLS playlist requests made by tabs in the current browser session.
- Stores up to 30 unique candidate URLs in `chrome.storage.local`.
- Lets the user copy a candidate URL and paste it into **Playlist Inspector**.
- Does not block, redirect, rewrite, or replay requests.
- Does not inspect page DOM, bypass logins, defeat access controls, or decrypt DRM-protected media.
- Candidate URLs may contain short-lived signed query parameters. Treat the extension's local list as sensitive and use **Clear** after testing.

## Install for the feasibility test

1. In Chrome 109, open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this `tools/browser-bridge` folder.
4. Open a provider page in a normal tab and start an episode.
5. Open the Yozora Browser Bridge extension popup. Candidate `.m3u8` requests should appear.
6. Copy one candidate URL.
7. Open Yozora HLS Lab, go to **Playlist Inspector**, paste the URL, and choose **Inspect playlist**.

## Pass criteria

The POC passes the capture gate when a real provider session produces a candidate URL in the popup. It passes the handoff gate when the copied URL is accepted by Playlist Inspector and the manifest is parsed.

A URL may be visible to the browser but still be unavailable to the Lab Worker because of expiring signatures, referer requirements, cookies, CORS, or Worker host policy. Those are separate downstream tests; capture alone is not proof of playback.

## Permissions

The prototype requests `webRequest`, `storage`, `tabs`, and broad host access so it can observe media requests whose CDN host differs from the provider page. It only listens to `onBeforeRequest` and does not request blocking access. This broad host permission is intentional for the feasibility prototype and should be narrowed or made user-granted before a distributable release.

## Compatibility

Uses Manifest V3 APIs available in Chrome 109. This is a browser extension, not an embedded Chromium runtime, so it does not require Node.js or Electron.
