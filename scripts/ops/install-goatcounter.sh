#!/bin/bash
# First installation only. Existing data and credentials are never replaced.
set -euo pipefail
umask 077
[[ $EUID == 0 && $(uname -sm) == "Linux x86_64" ]]
state=/var/lib/dykkepedia-goat
envfile=/etc/dykkepedia-goatcounter.env
bin=/usr/local/lib/dykkepedia-goatcounter
unit=/etc/systemd/system/dykkepedia-goatcounter.service
dropin=/etc/systemd/system/dykkepedia.service.d/goatcounter.conf
for path in "$state" "$envfile" "$bin" "$unit" "$dropin"; do
  if [[ -e $path || -L $path ]]; then echo "Already exists: $path" >&2; exit 1; fi
done
command -v sqlite3 >/dev/null
command -v openssl >/dev/null
echo "98d221cb9c8ef2bf76d8daa9cca647839f8d8b0bb5bc7400ff9337c5da834511  $1" | sha256sum -c -
gzip -dc "$1" > "$bin"
chmod 755 "$bin"
install -m 644 "$(dirname "$0")/dykkepedia-goatcounter.service" "$unit"
useradd --system --no-create-home --user-group --shell /usr/sbin/nologin dykkepedia-goat
install -d -m 700 -o dykkepedia-goat -g dykkepedia-goat "$state"
cd "$state"
runuser -u dykkepedia-goat -- "$bin" db create site -createdb -vhost 127.0.0.1 \
  -user.email admin@example.org -user.password "$(openssl rand -hex 20)" >/dev/null
runuser -u dykkepedia-goat -- "$bin" db create apitoken -user 1 -name dykkepedia -perm count >/dev/null
# v2.7.0 CLI omits stats from -perm. Grant count (2) + stats (64) only.
# Collect referrer categories (2) only. Disable sessions, device and location.
runuser -u dykkepedia-goat -- sqlite3 -bail goatcounter-data/db.sqlite3 > "$envfile" <<'SQL'
begin;
update sites set settings=json_set(settings,'$.collect',2,'$.data_retention',90);
update api_tokens set permissions='66' where name='dykkepedia';
commit;
select 'GOATCOUNTER_TOKEN=' || token from api_tokens where name='dykkepedia' and permissions='66';
SQL
test -s "$envfile"
install -d -m 755 "$(dirname "$dropin")"
printf '[Service]\nEnvironmentFile=%s\n' "$envfile" > "$dropin"
systemctl daemon-reload
systemctl enable --now dykkepedia-goatcounter.service
