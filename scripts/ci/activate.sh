#!/usr/bin/env bash
# Called on the Debian host by scripts/deploy.sh. Only accept a trusted
# operator package, decrypted locally after verifying the CI run and SHA.
set -euo pipefail
umask 077
archive=$1
sha=$2
base=/srv/dykkepedia
[[ $sha =~ ^[0-9a-f]{40}$ && $EUID == 0 && $(uname -sm) == "Linux x86_64" ]]
[[ -f /etc/dykkepedia.env && -d $base/releases ]]
[[ ! -e $base/current || -L $base/current ]]
id dykkepedia >/dev/null
exec 9>"$base/activate.lock"
flock -n 9
[[ $(tar -xOf "$archive" ./revision) == "$sha" ]] || { echo "Release revision mismatch" >&2; exit 1; }
release=$(mktemp -d "$base/releases/$sha.XXXXXXXX")
tar --no-same-owner -xzf "$archive" -C "$release"
[[ -f $release/serve.mjs && -f $release/server.js ]]
chgrp -R dykkepedia "$release"
chmod -R u=rwX,g=rX,o= "$release"
for dir in .next/cache .next/server/route-cache; do
  install -d -o dykkepedia -g dykkepedia -m 700 "$release/$dir"
done
old=$(readlink "$base/current" || true)
activate_release() {
  ln -s "$1" "$base/pending.$$" && mv -Tf "$base/pending.$$" "$base/current" &&
    systemctl restart dykkepedia
}
ready() {
  for attempt in {1..20}; do
    if curl -fsS --max-time 3 -H 'Host: dykkepedia.com' -H 'X-Forwarded-Proto: https' \
      http://127.0.0.1:3100/wiki/Spring 2>/dev/null | grep -F 'Spring' >/dev/null; then
      return 0
    fi
    sleep 1
  done
  return 1
}
if activate_release "$release" && ready; then
  if [[ -d /etc/dykkepedia-backup ]]; then
    install -m 0640 -g dykkepedia-backup "$release/revision" /etc/dykkepedia-backup/revision
  fi
  if [[ -f $release/digest.js ]]; then
    install -m 644 "$release"/dykkepedia-digest.{service,timer} /etc/systemd/system/
    systemctl daemon-reload
    systemctl enable --now dykkepedia-digest.timer
  fi
  if [[ -f $release/traffic.sh && -x /usr/bin/goaccess ]]; then
    id dykkepedia-traffic >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin dykkepedia-traffic
    install -m 644 "$release/traffic-pages.py" /usr/local/lib/dykkepedia-traffic-pages.py
    install -m 644 "$release/traffic.sh" /usr/local/lib/dykkepedia-traffic.sh
    install -m 644 "$release"/dykkepedia-traffic.{service,timer} /etc/systemd/system/
    systemctl daemon-reload
    systemctl enable --now dykkepedia-traffic.timer
    systemctl start --no-block dykkepedia-traffic.service
  fi
  echo "Running $sha on loopback. Verify HTTPS before opening traffic."
  exit 0
fi
echo "Readiness failed. Keep traffic paused and inspect the service log." >&2
if [[ -n $old ]]; then
  activate_release "$old" && ready && echo "Previous release restarted. Verify caches before reopening."
else
  systemctl stop dykkepedia
fi
exit 1
