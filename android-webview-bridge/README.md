# Yozora Mobile Bridge — WebView POC

A deliberately small Android app for testing what Android System WebView can observe while loading a provider embed. This is a diagnostic browser surface, not a full browser and not part of the playback engine runtime.

## First test

The app opens the previously tested Anixio embed by default:

`https://anixo.buzz/e/180136/1/sub?autoPlay=1&autoNext=1`

Use **OPEN** to reload the address, **CLEAR LOG** to reset the timeline, and **COPY JSON** to copy the captured diagnostics.

## What it records

- Main-frame navigation start and finish.
- Resource request URLs and HTTP methods exposed through `WebViewClient.shouldInterceptRequest`.
- A small allowlist of request headers when Android WebView supplies them: Referer, Origin, Accept, and Content-Type.
- HTTP errors and main-frame load errors.
- Query values whose parameter names look like credentials (token, key, auth, signature, secret, password) are redacted before display/export.

The log is capped at 400 events and the visible timeline shows the latest 45.

## Known limits — this POC is testing these

- This API is an observation hook, not a complete network debugger. It does not provide response bodies or a complete view of all browser/network activity.
- Redirect chains, service-worker traffic, browser-internal requests, and some media/network paths may not be fully represented.
- A missing playlist event does not prove the page did not request a playlist; it may mean this WebView hook did not expose that request.
- Request-header availability varies. Do not assume Referer or other headers will always be present.
- This build does not extract page secrets, defeat DRM, bypass provider access controls, or automatically inject credentials into Yozora.

## Build

The GitHub Actions workflow builds a debug APK with JDK 17, Android SDK, and Gradle 8.9. Open the workflow run and download the `yozora-webview-bridge-debug` artifact. No local Android Studio installation is required for the cloud build.

For local builds, use Android Gradle Plugin 8.7.3, Kotlin 2.0.21, JDK 17, and Android SDK 35.

## Pass/fail for the first experiment

1. APK installs and opens the embed.
2. Timeline shows page and resource events.
3. We can identify whether an `.m3u8` URL appears.
4. We can compare visible request metadata with the already-working manual Anixio playlist setup.

If the playlist is not visible, the next step is a focused diagnostic to establish which request path WebView omits—not an expansion into a full browser.
