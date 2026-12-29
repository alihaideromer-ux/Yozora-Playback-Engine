# STX Lab Cloudflare Pages preview assets

The `yozora-engine-pr-preview` Pages project builds the preview into `_site`.

The build must copy the shared STX browser modules into `_site/src/`:
- `src/stx-contracts.js`
- `src/stx-workspace-repository.js`

The preview-local playlist ingestion module is copied with the other `preview/*.js` files. Keep the STX asset existence checks in the Pages build command so missing browser dependencies fail the build instead of producing a broken preview.

This note documents the Pages project build configuration; it does not change playback or provider runtime behavior.
