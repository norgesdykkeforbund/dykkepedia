#!/usr/bin/env bash
# Provision the Dykkepedia server for CI-driven deployments.
# Run as root on the droplet. Idempotent — safe to re-run.
#
# Usage: sudo bash provision-deploy.sh
set -euo pipefail

DEPLOY_USER="dykkepedia-deploy"
DEPLOY_DIR="/srv/dykkepedia"
AGE_KEY_DIR="/etc/dykkepedia"

# --- Configuration ---
# The deploy SSH public key (safe to commit — it's a public key)
DEPLOY_SSH_PUBLIC_KEY="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAID2qS3yXbz8XYINH+L1pU3eN5AP+FJM1h1C7k0+3aHKX dykkepedia-deploy@github-actions"

# The server age key is generated on first run. The public key is printed
# and must be added as the GitHub variable DYKKEPEDIA_SERVER_RECIPIENT.
SERVER_AGE_KEY_FILE="${SERVER_AGE_KEY_FILE:-/root/server.agekey}"

# --- 1. Create the deploy user ---
if ! id "$DEPLOY_USER" &>/dev/null; then
  useradd --system --home-dir /var/lib/dykkepedia-deploy --shell /bin/bash "$DEPLOY_USER"
  mkdir -p /var/lib/dykkepedia-deploy
  chown "$DEPLOY_USER":"$DEPLOY_USER" /var/lib/dykkepedia-deploy
fi

# --- 2. Install the deploy SSH key ---
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /var/lib/dykkepedia-deploy/.ssh
echo "$DEPLOY_SSH_PUBLIC_KEY" > /var/lib/dykkepedia-deploy/.ssh/authorized_keys
chmod 600 /var/lib/dykkepedia-deploy/.ssh/authorized_keys
chown "$DEPLOY_USER":"$DEPLOY_USER" /var/lib/dykkepedia-deploy/.ssh/authorized_keys

# --- 3. Restrict the deploy user's SSH access ---
# Force command: only allow receiving files and running the activate script.
cat > /var/lib/dykkepedia-deploy/.ssh/authorized_keys <<EOF
restrict,command="/usr/local/bin/dykkepedia-deploy-receiver" $DEPLOY_SSH_PUBLIC_KEY
EOF
chmod 600 /var/lib/dykkepedia-deploy/.ssh/authorized_keys
chown "$DEPLOY_USER":"$DEPLOY_USER" /var/lib/dykkepedia-deploy/.ssh/authorized_keys

# --- 4. Install the deployment receiver script ---
# This script handles incoming releases: saves the archive, decrypts, activates.
cat > /usr/local/bin/dykkepedia-deploy-receiver <<'RECEIVER'
#!/usr/bin/env bash
# Restricted command for the CI deploy user. Reads the original SSH command,
# validates it, and performs only the allowed operation.
set -euo pipefail

BASE=/srv/dykkepedia
INCOMING=/var/lib/dykkepedia-deploy/incoming
mkdir -p "$INCOMING"

# Parse the SSH original command. Expected formats:
#   scp -t /var/lib/dykkepedia-deploy/incoming/dykkepedia.tar.gz.age
#   ssh ... activate <sha>
cmd="${SSH_ORIGINAL_COMMAND:-}"

case "$cmd" in
  "scp -t "*)
    # Receiving a file via scp. The scp protocol handles the rest.
    exec /usr/bin/scp -t "$INCOMING/"
    ;;
  "activate "*)
    sha="${cmd#activate }"
    if [[ ! "$sha" =~ ^[0-9a-f]{40}$ ]]; then
      echo "Invalid SHA" >&2
      exit 1
    fi
    exec /usr/local/bin/dykkepedia-activate "$sha"
    ;;
  *)
    echo "Command not allowed: $cmd" >&2
    exit 1
    ;;
esac
RECEIVER
chmod 755 /usr/local/bin/dykkepedia-deploy-receiver

# --- 5. Install the activation wrapper ---
# This runs as root (via sudo) and performs the actual activation.
# It decrypts the archive with the server's age key, verifies the SHA,
# backs up the database, and switches the release symlink.
cat > /usr/local/bin/dykkepedia-activate <<'ACTIVATE'
#!/usr/bin/env bash
# Activate a release. Called by the deploy receiver via sudo.
# Usage: dykkepedia-activate <sha>
set -euo pipefail

SHA="${1:?Usage: dykkepedia-activate <sha>}"
BASE=/srv/dykkepedia
INCOMING=/var/lib/dykkepedia-deploy/incoming
ARCHIVE="$INCOMING/dykkepedia.tar.gz.age"
AGE_KEY=/etc/dykkepedia/server.agekey

[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid SHA" >&2; exit 1; }
[[ -f "$ARCHIVE" ]] || { echo "No archive at $ARCHIVE" >&2; exit 1; }
[[ -f "$AGE_KEY" ]] || { echo "No age key at $AGE_KEY" >&2; exit 1; }

# Decrypt
echo "Decrypting release..."
age -d -i "$AGE_KEY" -o /tmp/dykkepedia.tar.gz "$ARCHIVE"

# Verify the embedded revision matches
embedded=$(tar -xOf /tmp/dykkepedia.tar.gz ./revision)
if [[ "$embedded" != "$SHA" ]]; then
  echo "Revision mismatch: expected $SHA, got $embedded" >&2
  rm -f /tmp/dykkepedia.tar.gz
  exit 1
fi
echo "Revision verified: $SHA"

# Back up the edits database before switching
echo "Backing up edits database..."
BACKUP_DIR=/var/lib/dykkepedia/backups
mkdir -p "$BACKUP_DIR"
BACKUP_FILE="$BACKUP_DIR/pre-deploy-${SHA:0:8}-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
if [[ -f /var/lib/dykkepedia/edits/edits.sqlite ]]; then
  sqlite3 /var/lib/dykkepedia/edits/edits.sqlite ".backup '$BACKUP_FILE'"
  echo "Backup saved: $BACKUP_FILE"
else
  echo "WARNING: No edits database found, skipping backup" >&2
fi

# Extract and activate
echo "Extracting release..."
release=$(mktemp -d "$BASE/releases/$SHA.XXXXXXXX")
tar --no-same-owner -xzf /tmp/dykkepedia.tar.gz -C "$release"
rm -f /tmp/dykkepedia.tar.gz

# Set ownership and permissions
chgrp -R dykkepedia "$release"
chmod -R u=rwX,g=rX,o= "$release"
for dir in .next/cache .next/server/route-cache; do
  install -d -o dykkepedia -g dykkepedia -m 700 "$release/$dir"
done

# Switch the symlink
old=$(readlink "$BASE/current" || true)
ln -s "$release" "$BASE/pending.$$"
mv -Tf "$BASE/pending.$$" "$BASE/current"

# Restart the service
echo "Restarting service..."
systemctl restart dykkepedia

# Health check
echo "Waiting for health check..."
for attempt in {1..20}; do
  if curl -fsS --max-time 3 -H 'Host: dykkepedia.com' -H 'X-Forwarded-Proto: https' \
    http://127.0.0.1:3100/wiki/Spring 2>/dev/null | grep -F 'Spring' >/dev/null; then
    echo "Health check passed. Running $SHA."
    # Clean up the encrypted archive
    rm -f "$ARCHIVE"
    exit 0
  fi
  sleep 1
done

echo "Health check FAILED. Rolling back..." >&2
if [[ -n "$old" ]]; then
  ln -s "$old" "$BASE/pending.$$"
  mv -Tf "$BASE/pending.$$" "$BASE/current"
  systemctl restart dykkepedia
  echo "Rolled back to previous release."
else
  systemctl stop dykkepedia
fi
exit 1
ACTIVATE
chmod 755 /usr/local/bin/dykkepedia-activate

# --- 6. Allow the deploy user to run the activation script as root ---
cat > /etc/sudoers.d/dykkepedia-deploy <<EOF
$DEPLOY_USER ALL=(root) NOPASSWD: /usr/local/bin/dykkepedia-activate
EOF
chmod 440 /etc/sudoers.d/dykkepedia-deploy

# --- 7. Install the server age private key ---
# If no key exists, generate one and print the public key for GitHub config.
if [[ ! -f "$SERVER_AGE_KEY_FILE" ]]; then
  echo "No server age key found. Generating one..."
  install -d -m 700 "$(dirname "$SERVER_AGE_KEY_FILE")"
  age-keygen -o "$SERVER_AGE_KEY_FILE"
  echo ""
  echo "=== ACTION REQUIRED ==="
  echo "Add this public key as the GitHub variable DYKKEPEDIA_SERVER_RECIPIENT:"
  age-keygen -y "$SERVER_AGE_KEY_FILE"
  echo "======================="
  echo ""
fi
derived_pub=$(age-keygen -y "$SERVER_AGE_KEY_FILE")
install -d -m 700 "$AGE_KEY_DIR"
install -m 600 -o root -g root "$SERVER_AGE_KEY_FILE" "$AGE_KEY_DIR/server.agekey"
echo "Server age public key: $derived_pub"

# --- 8. Install age if not present ---
if ! command -v age &>/dev/null; then
  echo "Installing age..."
  apt-get update -qq && apt-get install -y -qq age
fi

# --- 9. Install sqlite3 if not present (for backups) ---
if ! command -v sqlite3 &>/dev/null; then
  echo "Installing sqlite3..."
  apt-get install -y -qq sqlite3
fi

echo ""
echo "=== Provisioning complete ==="
echo "Deploy user: $DEPLOY_USER"
echo "Server age public key: $(age-keygen -y "$AGE_KEY_DIR/server.agekey")"
echo ""
echo "Next steps:"
echo "1. Add the server age public key as GitHub variable DYKKEPEDIA_SERVER_RECIPIENT"
echo "2. Add the Tailscale ACL rule: tag:dykkepedia-deploy -> dykkepedia-deploy@dykkepedia-v2:22"
echo "3. Configure Tailscale OIDC federation in the Tailscale admin console"
echo "4. Store TS_CLIENT_ID and TS_AUDIENCE as GitHub environment variables"
echo "5. Push the updated ci.yml workflow"
