#!/bin/bash
# Read only the canonical wiki log format. Never pass a raw URI to GoAccess.
set -euo pipefail
export LC_ALL=C
sections() {
  awk -v pages="${1:-}" '
    BEGIN {
      if (pages != "") while ((getline line < pages) > 0) {
        split(line, fields, "\t")
        publicPage[fields[1]] = fields[2]
      }
    }
    $2 == "GET" && $(NF-1) == "200" && $NF ~ /^[0-9]+$/ {
      section = ""
      path = $3
      for (i = 4; i <= NF-2; i++) path = path " " $i
      if (path ~ /^\/wiki\/[^\/]+$/) section = (path in publicPage ? publicPage[path] : "/wiki")
      else if (NF == 5 && $3 ~ /^\/(oversikt|sok|bilder|siste-endringer|om)?$/) section = $3
      # GoAccess requires a host. A constant means visitor metrics are meaningless.
      if (section != "") print "127.0.0.1", substr($1,1,10), substr($1,12,8), section, 200, $NF
    }'
}

if [[ ${1:-} == --sections ]]; then sections "${2:-}"; exit; fi
report() {
  goaccess - --no-global-config --no-progress --max-items=20000 \
    --log-format='%h %d %t %U %s %b' --date-format='%Y-%m-%d' --time-format='%T' -o json
}
if [[ ${1:-} == --report ]]; then report; exit; fi

shopt -s nullglob
cd /var/lib/dykkepedia-traffic
tmp=$(mktemp -d)
trap 'rm -f "$tmp/pages" "$tmp/report"; rmdir "$tmp"' EXIT
curl -fsS --max-time 30 -H 'Host: dykkepedia.com' -H 'X-Forwarded-Proto: https' \
  http://127.0.0.1:3100/sitemap.xml | python3 /usr/local/lib/dykkepedia-traffic-pages.py > "$tmp/pages"
test -s "$tmp/pages"
zcat -f /var/log/nginx/dykkepedia.log{,.[0-9]*} | sections "$tmp/pages" | report > "$tmp/report"
chmod 640 "$tmp/report"
mv "$tmp/report" report.json
