#!/usr/bin/env bash
# Builds the deploy payload for the API deploy route (docs/DEPLOY.md, route B).
# Bundles the Worker with wrangler --dry-run, packs worker.js plus every file in public/ into one
# base64 JSON blob, and pushes it to the orphan branch `deploy-tmp` as sql/deploy.b64.
# Prints "<N> files <sha256 of the base64 text, first 16 hex>" and the deploy-tmp commit sha.
#
# Env (defaults are what Claude sessions have used):
#   REPO   checkout of main            (default /mnt/project-files/ai-news)
#   BUILD  scratch dir for the bundle (default /tmp/ai-news-build; npx fetches wrangler if missing)
#   DTMP   checkout of branch deploy-tmp (default /tmp/ai-news-dtmp; created on first run)
# Run with stdin closed: bash scripts/build_deploy.sh < /dev/null
set -euo pipefail
REPO=${REPO:-/mnt/project-files/ai-news}
BUILD=${BUILD:-/tmp/ai-news-build}
DTMP=${DTMP:-/tmp/ai-news-dtmp}
[ -d "$DTMP/.git" ] || git clone -q --single-branch -b deploy-tmp "$(git -C "$REPO" remote get-url origin)" "$DTMP"
mkdir -p "$BUILD"
cp "$REPO/wrangler.jsonc" "$BUILD/"
rm -rf "$BUILD/src" "$BUILD/public" "$BUILD/migrations" "$BUILD/dist"
cp -r "$REPO/src" "$REPO/public" "$REPO/migrations" "$BUILD/"
cd "$BUILD"
npx wrangler deploy --dry-run --outdir dist --minify > /tmp/wr.log 2>&1 || { tail -20 /tmp/wr.log; exit 1; }
find dist -name '*.map' -delete
BUILD="$BUILD" DTMP="$DTMP" python3 - <<'PY'
import os, json, base64, hashlib
B = os.environ['BUILD']; T = os.environ['DTMP']
out = {}
for root, _, files in os.walk(B + '/public'):
    for f in files:
        full = os.path.join(root, f)
        out['/' + os.path.relpath(full, B + '/public')] = base64.b64encode(open(full, 'rb').read()).decode()
w = open(B + '/dist/worker.js').read()
out['worker.js'] = '\n'.join(l for l in w.split('\n') if not l.startswith('//# sourceMappingURL'))
s = base64.b64encode(json.dumps(out).encode()).decode()
os.makedirs(T + '/sql', exist_ok=True)
open(T + '/sql/deploy.b64', 'w').write(s)
print(len(out), 'files', hashlib.sha256(s.encode()).hexdigest()[:16])
PY
cd "$DTMP"
git add sql/deploy.b64
git -c user.name=Claude -c user.email=noreply@anthropic.com commit -qm "deploy payload"
git push -q origin deploy-tmp
git rev-parse HEAD
