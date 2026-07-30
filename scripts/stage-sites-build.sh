#!/usr/bin/env bash
set -euo pipefail

mkdir -p dist/server dist/assets

# Static assets are uploaded separately by Sites. Keeping a second copy in the
# Worker would push the server above Cloudflare's uncompressed size limit.
rsync -a --delete --delete-excluded \
  --exclude 'assets/' \
  --exclude 'server-functions/default/node_modules/' \
  --exclude 'sharp-*' \
  .open-next/ dist/server/
cp .open-next/worker.js dist/server/index.js
rsync -a --delete .open-next/assets/ dist/assets/
node scripts/patch-sites-handler.mjs

if find dist -type l -print -quit | grep -q .; then
  echo "Sites staging must not contain symbolic links." >&2
  exit 2
fi
