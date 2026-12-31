#!/usr/bin/env sh
set -eu
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
DEST="$ROOT/vendor/watch-runtime"
mkdir -p "$DEST"
curl -fsSL --retry 3 "https://cdn.jsdelivr.net/npm/hls.js@1.5.15/dist/hls.min.js" -o "$DEST/hls.min.js"
curl -fsSL --retry 3 "https://cdn.jsdelivr.net/npm/artplayer@5.2.5/dist/artplayer.js" -o "$DEST/artplayer.js"
mkdir -p "$DEST/licenses"
curl -fsSL --retry 3 "https://cdn.jsdelivr.net/npm/hls.js@1.5.15/LICENSE" -o "$DEST/licenses/hls.js-LICENSE"
curl -fsSL --retry 3 "https://cdn.jsdelivr.net/npm/artplayer@5.2.5/LICENSE" -o "$DEST/licenses/artplayer-LICENSE"
printf '%s\n' "Pinned Runtime vendor assets downloaded (hls.js 1.5.15, ArtPlayer 5.2.5)."
