#!/bin/bash
# Activate a reviewed package on the droplet. Never resume the old Vercel writer.
set -euo pipefail
if [[ ${1:-} == --droplet && $# == 3 ]]; then
  exec bash "$(dirname "$0")/ci/activate.sh" "$2" "$3"
fi
if [[ ${1:-} == --traffic-history && $# == 3 ]]; then
  exec bash "$(dirname "$0")/ops/install-traffic-history.sh" "$2" "$3"
fi
if [[ ${1:-} == --goatcounter && $# == 2 ]]; then
  exec bash "$(dirname "$0")/ops/install-goatcounter.sh" "$2"
fi
if [[ ${1:-} == --public-dump && $# == 2 ]]; then
  exec bash "$(dirname "$0")/ops/install-public.sh" "$2"
fi
if [[ ${1:-} == --mediawiki-transfer && $# == 1 ]]; then
  exec bash "$(dirname "$0")/ops/install-transfer.sh"
fi
echo "Usage: scripts/deploy.sh --droplet ARCHIVE COMMIT_SHA | --public-dump COMMIT_SHA | --mediawiki-transfer | --goatcounter GOATCOUNTER_GZ | --traffic-history SOURCE JSON" >&2
exit 2
