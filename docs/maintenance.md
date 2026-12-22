# Maintainer procedures

The public repository is `studentenesundervannsklubb/dykkepedia`. The owner's
fork is `kluvin/dykkepedia`. For local setup and the public picture download,
see the [README](../README.md#run-it-locally).

## Production

The [standalone build](self-hosting.md) exercises a separate hosting option.
GitHub Actions cannot deploy it. The active site uses the Vercel procedure below.

1. Check the [roadmap](roadmap-2026-12.md) and [deployment instructions](../AGENTS.md#checks-and-publication).
   Review the diff and confirm the intended commit is HEAD.
2. Before a schema change, verify a [private backup](backups.md) of all
   visitor tables. Keep local operator copies in the ignored `data/backups/`.
3. Run `scripts/deploy.sh` from the linked Vercel checkout. It uploads the
   committed tree as one archive, excluding `data/`, `scripts/` and their
   test suite. Run all repository checks in the full checkout first. Plain
   `vercel deploy` risks exhausting the daily file upload allowance.
4. Smoke-test affected pages and APIs on <https://scuba-smoky.vercel.app>
   at desktop and phone widths. Test saving, comments and votes from Norway.
   Check [proxy.ts](../proxy.ts) for country restrictions. Record any gaps.

Use a short-lived read-only token for production reads. Keep it out of logs
and version control.

```sh
turso db tokens create dykkepedia -r -e 1d
```

Ask before making a full copy of the production database.

### Frankfurt host

Use standard key-based SSH over Tailscale to `dykkepedia-v2`. Keep the
host key pinned. The DigitalOcean firewall currently allows UDP 41641.
Restore temporary operator-only SSH access through the control panel if
the tailnet fails. The [systemd unit](../scripts/ops/dykkepedia.service)
uses Node 24 in `/usr/local/bin`. Keep it patched separately from Debian.
Nginx uses Debian's HTTP GeoIP module and the country database from trixie-backports.
Refresh the database and reload Nginx after updates.

Use the [HTTP challenge site](../scripts/ops/dykkepedia-http.nginx) with
webroot `/var/www/acme` and the [HTTPS site](../scripts/ops/dykkepedia.nginx)
with a certificate covering both apex and www names. Prefer DNS validation
before cutover. Verify renewal with an Nginx reload hook. Open TCP 80 and
443 only after testing. Check redirect paths and queries. Do not change MX
or TXT records unrelated to certificate verification.

### Debian activation

The existing Vercel command takes no arguments. On a prepared x86-64 Debian
host, use the [standalone service and proxy](self-hosting.md) and create
`/srv/dykkepedia/releases` owned by root. Keep the service disabled until
its environment, database backup and recovery plan have been checked.
Download the encrypted manual CI package, verify the repository, branch,
full commit, account mode and successful job, then decrypt privately.
Transfer the trusted archive and the two deployment scripts from that commit
over SSH. On the server, with writes paused, run:

```sh
sudo scripts/deploy.sh --droplet /root/dykkepedia.tar.gz "$REVIEWED_COMMIT_SHA"
```

The installer checks the embedded SHA, switches a symlink and checks Spring
on port 3100. On failure it attempts to restart the previous release. The
SHA checks for mix-ups only. Never run it on an untrusted package.
Before admitting traffic, check HTTPS with the intended Host and SNI,
archive isolation, link targets, the latest edits and proxy controls.
If rolling back after accepting writes, follow the [rollback procedure](cutover-risk.md)
and extract a fresh copy of the previous release to avoid stale pages.

## Public data releases

Read the header of [public-dump.ts](../scripts/data/public-dump.ts) before
changing the export. With the local archive database and read-only production
credentials, `bun scripts/data/public-dump.ts` builds the SQLite file for
the public `data-<date>` release. Exclude visitor IDs, feedback, hidden or
unsaved items, camera metadata and raw import tables. See findings 1 and 11
in the [publication review](publication-review.md).

On a server with separate files, pass `--archive /var/lib/dykkepedia/media.sqlite`
and set `EDITS_DATABASE_URL=file:/var/lib/dykkepedia/edits.sqlite`. The latter
takes precedence over `TURSO_DATABASE_URL`. Check the revision count and date
against the active service. Choose an unused `--out` path for a second run.

Keep `data/.gitkeep` so libSQL can create `data/edits.sqlite` on a fresh clone.

## Private archive

Maintainers can request access to `studentenesundervannsklubb/dykkepedia-arkiv`.
Keep raw files and metadata out of the public repository and its releases.
They include IP addresses, contributor details and original camera metadata.

| Release | Contents and use |
| --- | --- |
| `archive-db-<date>` | Imported database with original pictures and wikitext. Unpack with `zstd -d --long=27` for the wiki tools. |
| `old-wiki-<date>` | MediaWiki export. Unpack the zip into ignored `data/dykkepedia-com/`. The December release also includes `dykkepedia-com-metadata-6083776-2026-12-05.tar.zst`. |
| `history-before-noreply-2026-12-05` | Code history before the privacy rewrite. Never publish this history. |

For the December snapshots, run the relevant command in a private working directory.

```sh
gh release download archive-db-2026-12-05 -R studentenesundervannsklubb/dykkepedia-arkiv
gh release download old-wiki-2026-12-05 -R studentenesundervannsklubb/dykkepedia-arkiv
```

See [MediaWiki sync](old-wiki-sync.md) before fetching changes or reconciling
pages edited in both versions.
