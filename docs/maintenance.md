# Maintainer procedures

The public repository is `studentenesundervannsklubb/dykkepedia`. The owner's
fork is `kluvin/dykkepedia`. For local setup and the public picture download,
see the [README](../README.md#run-it-locally).

## Production

The live v2 preview is <https://46.101.232.190>. The original wiki still
serves dykkepedia.com. Vercel is paused and Turso is a historical snapshot.
Do not use the no-argument Vercel deployment or restore its traffic.
The sole writer is the local Node service on the Frankfurt host.

1. Review the [roadmap](roadmap-2026-12.md), diff and intended commit. Run
   the [repository checks](../README.md#checks).
2. Back up [visitor tables](backups.md) from `/var/lib/dykkepedia/edits/edits.sqlite`
   and verify recovery before changes. Never put the recovery key on the server.
   Use `/var/lib/dykkepedia/media/media.sqlite` for read-only imported pictures.
   Both URLs in `/etc/dykkepedia.env` use absolute `file:` paths. There is no remote token.
3. Follow Debian activation below with accounts disabled until domain launch.
   Preserve the [SQLite systemd override](../scripts/ops/sqlite.conf) granting writes only to the edits directory
   in addition to release caches. Do not replace a live file under a running process.
4. Smoke-test map, history, media, search, editing and moderation. Verify
   indexing stays off. Pause submissions and reconcile newer local data before
   any rollback to another host. Ask before copying a full production database.

The IP certificate uses Certbot in `/opt/certbot`, a systemd service override,
the webroot challenge and automatic Nginx reload. Verify the short-lived
certificate with `/opt/certbot/bin/certbot renew --dry-run --cert-name dykkepedia-preview`.
The active Nginx sites are [preview and preview-http](../scripts/ops/preview.nginx) and `dykkepedia-http`.
At domain cutover coordinate the default TLS server and shared Nginx rate
limit and GeoIP definitions. Replace the preview with a redirect after testing.

### Frankfurt host

Use standard key-based SSH over Tailscale to `dykkepedia-v2`. Keep the
host key pinned. The DigitalOcean firewall allows UDP 41641 and TCP 80/443.
Restore temporary operator-only SSH access through the control panel if
the tailnet fails. The [systemd unit](../scripts/ops/dykkepedia.service)
uses Node 24 in `/usr/local/bin`. Keep it patched separately from Debian.
Nginx uses Debian's HTTP GeoIP module and the country database from trixie-backports.
Refresh the database and reload Nginx after updates.

Use the [HTTP challenge site](../scripts/ops/dykkepedia-http.nginx) with
webroot `/var/www/acme` and the [HTTPS site](../scripts/ops/dykkepedia.nginx)
with a certificate covering both apex and www names. Prefer DNS validation
before cutover. Verify renewal with an Nginx reload hook. Check redirect paths and queries. Do not change MX
or TXT records unrelated to certificate verification.

### Debian activation

On a prepared x86-64 Debian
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
changing the export. With the local archive database and the active edits file, `bun scripts/data/public-dump.ts` builds the SQLite file for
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
