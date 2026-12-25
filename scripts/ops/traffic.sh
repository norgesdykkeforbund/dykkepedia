#!/bin/bash
# Read only the canonical wiki log format. Never pass a raw URI to GoAccess.
set -euo pipefail
export LC_ALL=C
sections() {
  awk '
    $2 == "GET" && $(NF-1) == "200" && $NF ~ /^[0-9]+$/ {
      section = ""
      path = $3
      for (i = 4; i <= NF-2; i++) path = path " " $i
      if (path ~ /^\/wiki\/[^\/]+$/) section = "/wiki"
      else if (NF == 5 && $3 ~ /^\/(oversikt|sok|bilder|siste-endringer|om)?$/) section = $3
      # GoAccess requires a host. A constant means visitor metrics are meaningless.
      if (section != "") print "127.0.0.1", substr($1,1,10), substr($1,12,8), section, 200, $NF
    }'
}

if [[ ${1:-} == --sections ]]; then sections; exit; fi
report() {
  goaccess - --no-global-config --no-progress \
    --log-format='%h %d %t %U %s %b' --date-format='%Y-%m-%d' --time-format='%T' -o json
}
if [[ ${1:-} == --report ]]; then report; exit; fi

shopt -s nullglob
cd /var/lib/dykkepedia-traffic
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
zcat -f /var/log/nginx/dykkepedia.log{,.[0-9]*} | sections | report > "$tmp"
chmod 640 "$tmp"
mv "$tmp" report.json
