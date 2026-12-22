#!/bin/bash
# Install the proof-of-login page outside the Apache document root.
set -euo pipefail
umask 077
[[ $EUID == 0 ]]
dir=/etc/dykkepedia-transfer
settings=/var/lib/mediawiki/LocalSettings.php
grep -q '^\$wgReadOnly =' "$settings"
php -l scripts/accounts/OverforKonto.php
php -l scripts/accounts/legacy-settings.php
install -d -m 0750 -g www-data "$dir"
if [[ ! -f $dir/signing.key ]]; then
  php -r '$key = sodium_crypto_sign_secretkey(sodium_crypto_sign_keypair()); fwrite(fopen($argv[1], "xb"), $key);' "$dir/signing.key"
  chgrp www-data "$dir/signing.key"
  chmod 0640 "$dir/signing.key"
fi
install -m 0640 -g www-data scripts/accounts/{OverforKonto,legacy-settings}.php "$dir/"
if ! grep -qF "$dir/legacy-settings.php" "$settings"; then
  backup=$(mktemp /root/LocalSettings.before-transfer.XXXXXXXX)
  install -m 600 "$settings" "$backup"
  echo "Previous settings: $backup"
  tmp=$(mktemp /var/lib/.mw-transfer.XXXXXXXX)
  trap 'rm -f -- "$tmp"' EXIT
  cp -p "$settings" "$tmp"
  printf "\nrequire_once '%s/legacy-settings.php';\n" "$dir" >> "$tmp"
  php -l "$tmp"
  mv "$tmp" "$settings"
fi
