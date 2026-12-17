#!/bin/sh
# Rebuild public/push.js from scripts/push-entry.js. Needs: npm i firebase@12 esbuild (in any folder; pass it as $1).
set -e
DIR="${1:-$HOME/pushbuild}"
cd "$(dirname "$0")/.."
NODE_PATH="$DIR/node_modules" "$DIR/node_modules/.bin/esbuild" scripts/push-entry.js --bundle --minify --format=iife --target=es2020 --legal-comments=eof --outfile=public/push.js
