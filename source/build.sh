#!/usr/bin/env bash
# Builds ../index.html: bundles globe.js + main.js (+ three.js and textures) into one file
set -e
cd "$(dirname "$0")"
mkdir -p dist
npx esbuild main.js --bundle --format=iife --minify --target=es2020 --legal-comments=none --outfile=dist/bundle.js
python3 - <<'PY'
t = open('template.html').read()
b = open('dist/bundle.js').read().replace('</script', '<\\/script')
open('../index.html', 'w').write(t.replace('/*__BUNDLE__*/', b))
PY
echo "Wrote ../index.html"
