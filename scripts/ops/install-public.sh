#!/bin/bash
# Invoked by deploy.sh from an operator-reviewed package.
set -euo pipefail
[[ $EUID == 0 && $1 =~ ^[a-f0-9]{40}$ && -s public-dump.js && -s /etc/nginx/dykkepedia-public.htpasswd ]]
dir=/usr/local/lib/dykkepedia-public
install -d -m 755 "$dir"
install -d -m 750 -o dykkepedia -g www-data /var/lib/dykkepedia-public
install -m 644 public-dump.js "$dir/"
install -m 755 scripts/ops/public-dump.sh "$dir/"
echo "$1" > "$dir/revision"
chmod 644 "$dir/revision"
install -m 644 scripts/ops/dykkepedia-public.{service,timer} /etc/systemd/system/
install -m 644 scripts/ops/public-dump.nginx /etc/nginx/snippets/dykkepedia-public.conf
systemctl daemon-reload
systemctl start dykkepedia-public.service
systemctl enable --now dykkepedia-public.timer
