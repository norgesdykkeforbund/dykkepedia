# Recovering Dykkepedia

Goal for a single server, proposed 17 December 2026. Recover on a fresh host
after losing the server or its provider account. Aim for at most 15 minutes of
lost contributions and two hours to restore service. Measure both in a drill.
The repository contains a [manual backup tool](../scripts/data/private-backup.ts)
and a [test with generated data](../scripts/ci/backup.ts). A passing test
does not configure storage, a schedule or alerts.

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

[Turso's free tier](https://docs.turso.tech/features/point-in-time-recovery)
offers 24 hours of recovery for an existing database. It excludes deleted
databases. [Droplet backups](https://docs.digitalocean.com/products/backups/details/limits/)
exclude attached volumes. Retain independent copies with either host.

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
skips `media_files`. A timeout or an unexpected schema must fail the backup.
Monitor duration and response limits as uploads grow.

The local path uses [VACUUM INTO](https://sqlite.org/lang_vacuum.html#vacuuminto)
on a read-only connection. This includes committed data still in a write log.
Never copy a running database with a plain file copy. The tool discards sessions
and outstanding tokens from the snapshot, checks integrity, foreign keys and
ID counters, then encrypts. It refuses to replace an existing destination.

## Store and verify offsite

Use a private, versioned bucket in a separate account with independent billing
and recovery. Restrict the writer to adding objects under its prefix. Reserve
read, retention and deletion privileges for separate operators. Configure a
retention period with [Object Lock](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)
and test the controls on disposable objects before storing private data.

For example, with AWS CLI v2, an approved destination and the write-only role,
use a [conditional write](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html).
Record the object key, returned version ID, checksum, snapshot time, table
counts and running commit in a separately protected log.

```sh
key="dykkepedia/edits/$name"
sha256sum "$file"
aws s3api put-object --bucket "$bucket" --key "$key" --body "$file" \
  --if-none-match '*' --checksum-algorithm SHA256
```

Proposed starting policy, subject to storage costs and privacy review.

- Take a snapshot every ten minutes. Have a monitor outside the server alert
  two maintainers if the newest confirmed remote snapshot is over 15 minutes
  old. Check the snapshot time and expected size, not just a successful upload.
- Keep frequent snapshots for one day and one daily snapshot for 30 days.
  Use separate retention rules for each set. Account for old object versions.
  Review storage use as photos accumulate. Each snapshot is a full copy of
  the changing data. Never extend personal data retention by accident.
- Restore from the bucket before relying on it, then monthly and after
  changes to storage, keys or schema. Exercise both keys independently.

## Restore without the original server

1. Pause submissions. Preserve any surviving database and newer writes.
   Pick a known good version from before the incident. Verify provenance
   against the independent log. Anyone with the public recipients can
   encrypt a new file.
2. On a clean recovery machine use the read role and one custodian's identity.
   Use an empty private directory, the recorded object version and SHA-256.

   ```sh
   set -euo pipefail
   umask 077
   work=$(mktemp -d)
   file="$work/snapshot.sqlite.age"
   aws s3api get-object --bucket "$bucket" --key "$key" --version-id "$version" \
     --checksum-mode ENABLED "$file"
   printf '%s  %s\n' "$expected_sha256" "$file" | sha256sum --check
   bun scripts/data/private-backup.ts restore "$file" "$work/edits.sqlite" "$identity"
   ```

3. Start an [isolated release](self-hosting.md) with the restored file and a
   separate media copy. Disable outbound mail and public access. Check table
   counts, the latest revision, photos and credits, hidden items, feedback,
   permissions and a new save. Reconcile role changes, revoked credentials,
   removed personal data and moderation decisions since the snapshot before
   reopening. Keep sign-in disabled if revocations cannot be verified.
4. Record the last recovered write and elapsed time. Bring up exactly one
   writable service. Confirm the next independent backup succeeds. Follow
   the [domain and rollback checklist](cutover-risk.md).

## Evidence from 17 December 2026

An isolated restore of synthetic contributions matched all 11 durable tables
including photos. Member and administrator sign-in, revocations, moderated
items, expired sessions, invalid invitations and a fresh save were checked in
Chromium. The Turso path was tested over loopback against a local libSQL
server. A 64.6 MiB test with concurrent writes produced consistent snapshots.
No provider-side retention, real account recovery or production restore was
tested. Run `bun scripts/ci/backup.ts` for the portable regression test.
