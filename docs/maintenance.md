# Maintainer procedures

The public repository is `norgesdykkeforbund/dykkepedia`. The owner's
fork is `kluvin/dykkepedia`. For local setup and the public picture download,
see the [README](../README.md#run-it-locally).

## Production

The live site is <https://dykkepedia.com>. The read-only wiki is at
<https://arkiv.dykkepedia.com>. Vercel is paused and Turso is a historical snapshot.
Do not use the no-argument Vercel deployment or restore its traffic.
The sole writer is the local Node service on the Frankfurt host.

1. Review the [roadmap](roadmap-2026-12.md), diff and intended commit. Run
   the [repository checks](../README.md#checks).
2. Back up [visitor tables](backups.md) from `/var/lib/dykkepedia/edits/edits.sqlite`
   and verify recovery before changes. Never put the recovery key on the server.
   Use `/var/lib/dykkepedia/media/media.sqlite` for read-only imported pictures.
   Both URLs in `/etc/dykkepedia.env` use absolute `file:` paths. There is no remote token.
3. Follow Debian activation below with the accounts-enabled package for
   dykkepedia.com. Verify the accounts-enabled marker, not just the revision.
   The preview package at the same SHA disables account login and changes moderation access.
   Preserve the [SQLite systemd override](../scripts/ops/sqlite.conf) granting writes only to the edits directory
   in addition to release caches. Do not replace a live file under a running process.
4. Smoke-test map, history, media, search, editing and moderation. Verify
   indexing is enabled only on the canonical domain. Pause submissions and reconcile newer local data before
   any rollback to another host. Ask before copying a full production database.

The IP certificate uses Certbot in `/opt/certbot`, a systemd service override,
the webroot challenge and automatic Nginx reload. Verify the short-lived
certificate with `/opt/certbot/bin/certbot renew --dry-run --cert-name dykkepedia-preview`.
Load [dykkepedia](../scripts/ops/dykkepedia.nginx) before
[preview](../scripts/ops/preview.nginx) for shared log and GeoIP definitions.
Keep dykkepedia-http for ACME. The IP redirects normal requests to .com,
but the authenticated monthly export and IP certificate challenges stay on the IP.
The .com and .no certificates renew via webroot. The separate `dykkepedia.no`
certificate covers apex and www; nginx redirects both to the same URI on .com.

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
with certificates covering both apex and www names. For a .no cutover, stage
the HTTPS configuration and back up visitor data and nginx files before
changing only the apex A record to the production host. Issue the separate
certificate with `certbot certonly --webroot -w /var/www/acme --cert-name dykkepedia.no -d dykkepedia.no -d www.dykkepedia.no`,
then activate only after `nginx -t`. Verify renewal with the Nginx reload hook
and `certbot renew --dry-run --cert-name dykkepedia.no`. Check redirect paths
and queries. Do not change MX or TXT records unrelated to certificate verification.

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

On a server with separate files, pass `--archive /var/lib/dykkepedia/media/media.sqlite`
and set `EDITS_DATABASE_URL=file:/var/lib/dykkepedia/edits/edits.sqlite`. The latter
takes precedence over `TURSO_DATABASE_URL`. Check the revision count and date
against the active service. Choose an unused `--out` path for a second run.

### Monthly publication

The droplet prepares a sanitized export on day 1 at 01:10 UTC. The
[release workflow](../.github/workflows/public-data.yml) fetches it on
day 2 at 04:37 UTC and can also run manually on develop. The release tag
points at the deployed site revision. The manifest also records the
exporter revision. The workflow checks the month, SHA-256 and compression
before creating a release. Keep the Actions schedule active and check for
a new release each month. GitHub may disable schedules in idle public repos.

To update the exporter, build from a reviewed clean commit with
`bun build scripts/data/public-dump.ts --target=bun --outfile=public-dump.js`
in a temporary package alongside `scripts/deploy.sh` and `scripts/ops/`.
Transfer the package privately and run `scripts/deploy.sh --public-dump COMMIT_SHA`
as root from its directory. Refresh it when the picture index or schema changes.
The service needs Bun, sqlite3 and zstd. The app cannot write to the staging
directory under its systemd filesystem policy. Only compressed, checked data
and a manifest are served by the [two Nginx locations](../scripts/ops/public-dump.nginx).
Use a separate random password for the release reader, with a hash for
user `release` in `/etc/nginx/dykkepedia-public.htpasswd` (root:www-data 0640)
and the password in the Actions secret `PUBLIC_DUMP_READER`. No GitHub token
is stored on the droplet. Keep the IP certificate valid or update the workflow
origin and Nginx configuration together at DNS cutover.

To retry, inspect `journalctl -u dykkepedia-public`, fix any failed checks,
run `systemctl start dykkepedia-public` and inspect the counts before dispatch.
Never replace a published tag. Check for an incomplete draft before retrying
an interrupted upload. Split large files before the 2 GiB per-asset limit.
Public data releases cannot restore accounts or private feedback.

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

## Moderator traffic report

Only signed-in administrators can view /moderering/trafikk. The dashboard
uses GoatCounter for page views and rankings. Verify the seven-day default, custom inclusive UTC dates within the last 90 days,
section counts and accessible tables. With no data or an unavailable service,
show a status message. Keep GoAccess separate for server diagnostics.

On hosts with /usr/bin/goaccess, the optional dykkepedia-traffic.timer job
writes /var/lib/dykkepedia-traffic/report.json hourly. Inspect it on the
host only. The worker matches wiki paths against the public sitemap.
Counts include bots and prefetches. The required host is a constant.

### GoatCounter

Historical estimates stay in separate daily JSON snapshots in
/var/lib/dykkepedia-traffic, outside the release and GoatCounter. On the
host, pass the existing wiki logs through traffic.sh --sections with the
public sitemap allowlist, then through scripts/ops/backfill-traffic.py.
Check the daily counts, file digest and exclusive cutover. Only install
reviewed aggregates with scripts/deploy.sh --traffic-history nginx FILE.
The installer refuses to overwrite a snapshot. Do not import server requests
as browser views. Install the separately reviewed archive snapshot with
scripts/deploy.sh --traffic-history mediawiki FILE. Combine disjoint time
windows only in the dashboard. Verify one daily total across the
cutover with the GoatCounter marker on 25 December. Check «Vis varmekart»
against the same dates. Anonymous requests to /api/moderering/trafikk
must fail. The heatmap uses site coordinates, never reader locations.

A hidden
tab counts when shown. A prefetch does not mount a page. Repeated visits
count. Automated browsers that mimic readers can still count and a reader
blocking scripts may be absent. Referral names come from a fixed list on
initial navigation. AI referrals do not measure crawler or MCP activity.

For the first install on Debian x86-64, download the upstream
[GoatCounter v2.7.0 Linux amd64 gzip](https://github.com/arp242/goatcounter/releases/tag/v2.7.0).
With sqlite3 and openssl installed, run
`bash scripts/deploy.sh --goatcounter /absolute/path/to/goatcounter-v2.7.0-linux-amd64.gz`
as root before activating the accounts package. It verifies the pinned digest,
creates a dedicated user, configures a private site with 90-day retention and
only referrer collection, and adds a root-only token file to the web service.
The CLI permission workaround is specific to 2.7.0. Review before upgrading.
Do not publish port 3187 or add a reverse proxy to the native dashboard.

Verify the loopback listener and service with `systemctl status dykkepedia-goatcounter`.
After activation, open a public article, allow a minute for aggregation, and
check /moderering/trafikk as an administrator. Inspect the journal if the
report is unavailable. To pause collection,
set GOATCOUNTER_TOKEN to an empty value in the service environment file
after preserving it privately, then restart the app. Keep the analytics
database separate from edits, public dumps and release artifacts.
