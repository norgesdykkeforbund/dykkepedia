# Recovering Dykkepedia

The [backup tool](../scripts/data/private-backup.ts) runs manually or under the [Debian timer](#debian-timer). The proposed targets are
at most 15 minutes of lost contributions and two hours to restore service.

## What to keep

| Data | Independent copy |
| --- | --- |
| Application, imported pages, old links, histories and picture credits | Mirror the repository and record the deployed commit with each backup. |
| Imported media | Keep a verified copy of the matching public SQLite release outside GitHub. Refresh it when the imported media change. Preserve the original restricted archive separately. |
| Edits, new photos, comments, votes, check-ins, feedback, hidden items, accounts and claims | Encrypt the private database snapshot below. Include uploads even if they have no article yet. |
| Domain, DNS, service configuration, mail and operator access | Keep a separate organisation-controlled recovery record. Give two custodians independent access. |

The public data release omits private and moderation state. Never restore it
as the edits database or publish a private backup. Keep the backup identity
keys off the web server and out of CI. Losing every key loses access to the
backups. Anyone with one of them can read the private data.

## Create a snapshot

Run from a trusted checkout with Bun, locked dependencies and
[age](https://github.com/FiloSottile/age). Each custodian generates a key
offline with `age-keygen`. Put only the public recipients, one per line, in
the backup host's protected recipients file. Check their fingerprints with
the custodians. Use a private work directory on encrypted storage with space
for a plaintext snapshot and an encrypted copy. Check for abandoned scratch
directories after a power failure.

```sh
set -euo pipefail
umask 077
recipients=/etc/dykkepedia/backup-recipients
name="$(date -u +%Y%m%dT%H%M%SZ)-$(git rev-parse --short HEAD).sqlite.age"
file="/var/backups/dykkepedia/$name"
bun scripts/data/private-backup.ts save /var/lib/dykkepedia/edits.sqlite "$file" "$recipients"
```

For Turso replace the local input path with `--turso`. Set `EDITS_DATABASE_URL`
explicitly and supply a short-lived, read-only `EDITS_AUTH_TOKEN` using the
[maintainer procedure](maintenance.md#production). Use a trusted backup host
outside public CI. The tool reads the visitor tables in one transaction and
skips the imported `media_files`, `pages`, `page_images` and `categories` tables. A timeout or an unexpected schema must fail the backup.
Monitor duration and response limits as uploads grow.

The local path uses [VACUUM INTO](https://sqlite.org/lang_vacuum.html#vacuuminto)
on a read-only connection. This includes committed data still in a write log.
Never copy a running database with a plain file copy. The tool discards sessions
and outstanding tokens from the snapshot, checks integrity, foreign keys and
ID counters, then encrypts. It refuses to replace an existing destination.

## Store and verify offsite

Upload the encrypted file to private storage in an independent account.
Give the server permission only to add new versions. Protect existing
copies against deletion. Record each version, SHA-256, snapshot time,
table counts and deployed commit in a separate, protected log.

Review privacy and costs before adopting this schedule.

- Take a snapshot every ten minutes. Alert two maintainers from an external
  monitor if the newest verified offsite snapshot is over 15 minutes old.
- Keep frequent copies for one day and daily copies for 30 days.
- Test both recovery keys independently before launch, monthly and after
  changes to storage, keys or schema.

## Restore without the original server

1. Pause submissions. Preserve the surviving database and any newer writes.
2. On a clean machine, download a known good version to a private directory.
   Set `file` to its `.sqlite.age` path, `expected_sha256` to the independently recorded
   checksum and `identity` to one custodian's private key file.

   ```sh
   set -euo pipefail
   umask 077
   work=$(mktemp -d)
   printf '%s  %s\n' "$expected_sha256" "$file" | sha256sum --check
   bun scripts/data/private-backup.ts restore "$file" "$work/edits.sqlite" "$identity"
   ```

3. Start an [isolated release](self-hosting.md) with the restored file and a
   separate media copy. Disable outbound mail and public access. Check table
   counts, revision authors, photos and credits, hidden items, feedback,
   permissions and a new save. Reconcile role changes, revoked credentials,
   removed personal data and moderation decisions since the snapshot before
   reopening. Keep sign-in disabled if revocations cannot be verified.
4. Record the last recovered write and elapsed time. Bring up exactly one
   writable service. Confirm the next independent backup succeeds. Follow
   the [domain and rollback checklist](cutover-risk.md).

Run [`bun scripts/ci/backup.ts`](../scripts/ci/backup.ts) with synthetic data
to check the tool. Verify the actual offsite copy separately before cutover.


## Debian timer

The [service](../scripts/ops/dykkepedia-backup.service) runs as a dedicated
`dykkepedia-backup` system user without a login. Install Bun, age, curl and
rclone. Build the CLI in a clean checkout with locked dependencies using
`bun build --target=bun scripts/data/private-backup.ts --outfile "$work/private-backup.js"`.
Install the bundle and executable [snapshot.sh](../scripts/ops/snapshot.sh)
in `/usr/local/lib/dykkepedia-backup/` as root. Install both units from
`scripts/ops` in `/etc/systemd/system/` and run `systemctl daemon-reload`.

In `/etc/dykkepedia-backup/` use root ownership, group `dykkepedia-backup`,
mode 0750 for the directory and 0640 for the three files below.

- `revision` holds the deployed full commit SHA. The activation script updates it.
- `recipients` contains only public age keys. Keep recovery identities offline.
- `rclone.conf` defines the private remote. Use a dedicated credential with
  object write and read access, without permission to delete or shorten
  retention. Configure version retention and expiry in the storage account.
  Use a backend that works with a read-only configuration.

Use mode 0600 and root ownership for `settings`. Set `BACKUP_SOURCE=--turso`,
`EDITS_DATABASE_URL`, read-only `EDITS_AUTH_TOKEN`, `BACKUP_REMOTE=remote:bucket/path`
and `BACKUP_HEARTBEAT` (a private HTTPS success URL). Monitor token expiry
and rotate before it expires. For local storage replace the source with the
absolute edits path and grant the backup user read access to that file and
directory. Recheck journal access under live writes.

Start `dykkepedia-backup.service` once. Check the journal for the digest,
download the encrypted file on an independent machine and perform the restore
above. Test a missing heartbeat. Only then run
`systemctl enable --now dykkepedia-backup.timer`. The script uploads a unique
encrypted object, reads it back, compares SHA-256 and signals success.
The external monitor must detect missed runs even when the server is down.
The job never deletes remote objects. Each snapshot includes visitor uploads,
so track storage use and review retention as the wiki grows.
