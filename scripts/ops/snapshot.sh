#!/usr/bin/env bash
# Run as a dedicated backup user. The remote must have independent retention.
set -euo pipefail
umask 077
: "${BACKUP_REMOTE:?Set an rclone remote and path}"
: "${BACKUP_SOURCE:?Set --turso or an absolute SQLite path}"
: "${BACKUP_RECIPIENTS:?Set the age recipients file}"
: "${BACKUP_REVISION:?Set the release revision file}"
[[ $BACKUP_REMOTE =~ ^[a-zA-Z0-9_-]+:.+ && $BACKUP_REMOTE != *$'\n'* ]]
[[ $BACKUP_SOURCE == --turso || $BACKUP_SOURCE == /* ]]
sha=$(cat "$BACKUP_REVISION")
[[ $sha =~ ^[0-9a-f]{40}$ ]]
name="$(date -u +%Y%m%dT%H%M%SZ)-$sha.sqlite.age"
remote="${BACKUP_REMOTE%/}/$name"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
file="$work/$name"
bun "$(dirname "$0")/private-backup.js" save "$BACKUP_SOURCE" "$file" "$BACKUP_RECIPIENTS"
digest=$(sha256sum "$file" | cut -d' ' -f1)
rclone copyto --immutable "$file" "$remote"
actual=$(rclone cat "$remote" | sha256sum | cut -d' ' -f1)
[[ $actual == "$digest" ]] || { echo "Remote checksum mismatch" >&2; exit 1; }
printf 'Verified %s  %s\n' "$digest" "$name"
# A missed heartbeat must alert even if the whole server disappears.
if [[ -n ${BACKUP_HEARTBEAT:-} ]]; then
  [[ $BACKUP_HEARTBEAT == https://* ]]
  curl -fsS --max-time 15 --output /dev/null "$BACKUP_HEARTBEAT"
fi
