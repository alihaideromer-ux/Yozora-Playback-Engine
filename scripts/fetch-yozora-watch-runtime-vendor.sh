#!/usr/bin/env sh
set -eu
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
DEST="$ROOT/vendor/watch-runtime"
NPM_ROOT="$DEST/npm"
mkdir -p "$DEST" "$DEST/licenses"
npm install --prefix "$NPM_ROOT" --no-save --no-package-lock --ignore-scripts --no-audit --no-fund \
  "hls.js@1.5.15" "artplayer@5.2.5"
node - "$NPM_ROOT" <<'NODE'
const path = require('path');
const root = process.argv[2];
const expected = { 'hls.js': '1.5.15', artplayer: '5.2.5' };
Object.keys(expected).forEach(name => {
  const pkg = require(path.join(root, 'node_modules', name, 'package.json'));
  if (pkg.version !== expected[name]) throw new Error(name + ' version mismatch: ' + pkg.version);
});
NODE
cp "$NPM_ROOT/node_modules/hls.js/dist/hls.min.js" "$DEST/hls.min.js"
cp "$NPM_ROOT/node_modules/artplayer/dist/artplayer.js" "$DEST/artplayer.js"
cp "$NPM_ROOT/node_modules/hls.js/LICENSE" "$DEST/licenses/hls.js-LICENSE"
curl -fsSL --retry 3 "https://raw.githubusercontent.com/zhw2590582/ArtPlayer/f1fcbd7/LICENSE" -o "$DEST/licenses/artplayer-LICENSE"
rm -rf "$NPM_ROOT"
printf '%s\n' "Pinned Runtime vendor assets downloaded (hls.js 1.5.15, ArtPlayer 5.2.5)."
