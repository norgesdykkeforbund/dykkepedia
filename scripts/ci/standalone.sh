#!/usr/bin/env bash
# Build in a fresh checkout. A private .env or database must never enter a release.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
for name in .env*; do
  if [[ -f "$name" && "$name" != .env.example ]]; then
    echo "Build in a clean checkout without .env files." >&2
    exit 1
  fi
done
if [[ -n "$(find data -mindepth 1 ! -name .gitkeep -print -quit)" ]]; then
  echo "Use a clean checkout with only data/.gitkeep." >&2
  exit 1
fi
unset TURSO_DATABASE_URL TURSO_AUTH_TOKEN EDITS_DATABASE_URL EDITS_AUTH_TOKEN MODERATION_TOKEN
unset ACCOUNT_RESEND_KEY ACCOUNT_LEGACY_FILE ACCOUNT_SMTP_URL ACCOUNT_MAIL_FROM ACCOUNT_ORIGIN DYKKEPEDIA_ORIGIN DYKKEPEDIA_INDEXING NEXT_DIST_DIR
case "${1:-}" in
  "") export NEXT_PUBLIC_ACCOUNTS_ENABLED=false ;;
  --accounts) export NEXT_PUBLIC_ACCOUNTS_ENABLED=true ;;
  *) echo "Usage: $0 [--accounts]" >&2; exit 2 ;;
esac
export NEXT_TELEMETRY_DISABLED=1
DYKKEPEDIA_STANDALONE=true bun run build

app=.next/standalone
if [[ "$NEXT_PUBLIC_ACCOUNTS_ENABLED" == true ]]; then
  bun build scripts/accounts/digest.ts --target=bun --define 'process.env.NODE_ENV="production"' --outfile "$app/digest.js"
  cp scripts/ops/dykkepedia-digest.{service,timer} "$app/"
  cp scripts/ops/traffic.sh scripts/ops/traffic-pages.py scripts/ops/dykkepedia-traffic.{service,timer} "$app/"
  TZ=Europe/Oslo bun scripts/ci/digest.ts "$app/digest.js"
fi
if [[ -n ${GITHUB_SHA:-} ]]; then
  echo "$GITHUB_SHA" > "$app/revision"
fi
echo "$NEXT_PUBLIC_ACCOUNTS_ENABLED" > "$app/accounts-enabled"
cp -R public "$app/"
cp -R .next/static "$app/.next/"
cp scripts/ci/serve.mjs LICENSE NOTICE.md "$app/"
for source in content/*.json content/archive/*.json; do
  cmp "$source" "$app/$source"
done
if [[ -n "$(find "$app" \( -name '.env*' -o -name '*.sqlite*' -o -name '*.pem' \) -print -quit)" || -d "$app/data" ]]; then
  echo "Unexpected private file in standalone output." >&2
  exit 1
fi
mkdir -p dist
tar -czf dist/dykkepedia.tar.gz -C "$app" .
du -sh "$app" dist/dykkepedia.tar.gz

# Exercise the archive away from the checkout, without access to its node_modules.
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/site"
tar -xzf dist/dykkepedia.tar.gz -C "$tmp/site"
NODE_ENV=production bun scripts/ci/smoke.ts "$tmp"
