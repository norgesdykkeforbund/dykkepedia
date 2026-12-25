#!/bin/bash
# Install a reviewed daily aggregate once. Do not replace snapshots or touch GoatCounter.
set -euo pipefail
umask 077
[[ $EUID == 0 && ( $1 == nginx || $1 == mediawiki ) && -s $2 ]]
dir=/var/lib/dykkepedia-traffic
[[ -d $dir && ! -L $dir ]]
tmp=$(mktemp "$dir/.history.XXXXXXXX")
trap 'rm -f "$tmp"' EXIT
install -m 640 -g dykkepedia "$2" "$tmp"
ln -T "$tmp" "$dir/$1.json"
