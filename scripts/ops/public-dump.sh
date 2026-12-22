#!/bin/bash
# Only the verified compressed export and its manifest are served to Actions.
set -euo pipefail
umask 077
cd /var/lib/dykkepedia-public
work=$(mktemp -d ./build.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
tools=/usr/local/lib/dykkepedia-public
media=/var/lib/dykkepedia/media/media.sqlite
edits=/var/lib/dykkepedia/edits/edits.sqlite
db=$work/public.sqlite
day=$(date -u +%F)
DUMP_EXPORTER_SHA=$(cat "$tools/revision")
export DUMP_EXPORTER_SHA
site=$(cat /srv/dykkepedia/current/revision)
[[ $DUMP_EXPORTER_SHA =~ ^[a-f0-9]{40}$ && $site =~ ^[a-f0-9]{40}$ ]]
EDITS_DATABASE_URL="file:$edits" /usr/local/bin/bun "$tools/public-dump.js" --archive "$media" --out "$db"
query() { sqlite3 -readonly -bail "$db" "$1"; }
[[ $(query "select group_concat(name,',') from (select name from sqlite_schema where type='table' and name!='sqlite_sequence' order by name)") == about,checkin_photos,checkins,comments,media_files,page_pictures,revisions,votes ]]
[[ $(query "select value from about where key='pictures_left_out'") == none ]]
[[ $(query 'select count(*) from media_files') -gt 0 ]]
[[ $(query "select count(*) from votes where voter != 'fjernet-' || rowid") == 0 ]]
for table in comments checkin_photos page_pictures; do
  [[ $(query "select count(*) from $table where hidden is not 0 or voter is not ''") == 0 ]]
done
[[ $(query 'select count(*) from page_pictures p left join revisions r on r.id=p.revision_id where r.id is null') == 0 ]]
for table in checkins checkin_photos; do
  [[ $(query "select count(*) from $table p left join comments c on c.id=p.comment_id where c.id is null") == 0 ]]
done
revisions='select count(*),max(id),max(created_at) from revisions'
[[ $(query "$revisions") == "$(sqlite3 -readonly -bail "$edits" "$revisions")" ]]
query 'select count(*),count(taken_at) from media_files'
query "$revisions"
zstd -q -T1 -3 "$db" -o "$work/data.zst"
zstd -tq "$work/data.zst"
[[ $(stat -c %s "$work/data.zst") -lt 2147483648 ]]
digest=$(sha256sum "$work/data.zst" | cut -d' ' -f1)
printf '%s %s %s %s\n' "$day" "$digest" "$site" "$DUMP_EXPORTER_SHA" > "$work/manifest"
chmod 640 "$work/data.zst" "$work/manifest"
mv "$work/data.zst" data.zst
mv "$work/manifest" manifest
