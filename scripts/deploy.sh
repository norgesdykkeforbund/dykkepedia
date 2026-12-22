#!/bin/bash
# Activate a reviewed package on the droplet. Never resume the old Vercel writer.
set -euo pipefail
if [[ ${1:-} == --droplet && $# == 3 ]]; then
  exec bash "$(dirname "$0")/ci/activate.sh" "$2" "$3"
fi
echo "Usage: scripts/deploy.sh --droplet ARCHIVE COMMIT_SHA" >&2
exit 2
