# Running Dykkepedia on a Linux server

Keep a tested way to run v2 on a Debian droplet or another VPS without a
MediaWiki server. The [workflow](../.github/workflows/ci.yml) checks the
archive in isolation. Publishing, DNS, accounts and indexing are separate
decisions. The existing site stays online during testing.

## What moves

| Part | Where it belongs |
| --- | --- |
| Next.js, dependencies, imported pages, credits and public history | Replaceable release directory |
| Pictures | Turso, or the public SQLite download on persistent storage |
| Edits, uploads, votes, moderation and accounts | Private persistent database, backed up separately |
| DNS, billing, secrets and recovery | Organisation-controlled accounts with at least two maintainers |

Keep Turso on Vercel and during the first server rehearsal. A single server
with persistent storage can use local SQLite after verifying an independent
[offsite backup and restore](backups.md). Use an isolated database for every
rehearsal. A public download omits private and moderation data and cannot
restore the live service. Other frontends can use the structured
[page documents](../content/docs.json), [document model](../lib/doc/page-doc.ts)
and [public releases](https://github.com/studentenesundervannsklubb/dykkepedia/releases).
Preserve the page histories, picture credits and [licences](../NOTICE.md).

## Build and check

Pull requests and pushes to develop run the locked installs, advisory checks,
type checking, lint, tests and document round trips. The last step builds the
[standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output),
adds public and static assets, and starts an extracted copy outside the checkout.
It checks the map, overview, Om, an article edited before startup, old URLs,
search, pictures, native resizing, moderation, country limits and a save that
must invalidate the cache. The build has no production database. Wiki pages
render on first use, then cache until a save. The map, overview and Om read
live data at request time. CI repeats the [historical URL checks](cutover-risk.md)
using a generated image at each archived path. Check the original files
separately with a local media copy before cutover.

On 17 December 2026 the [Linux build](https://github.com/studentenesundervannsklubb/dykkepedia/actions/runs/50084754383)
was 25 MiB compressed and 80 MiB extracted, excluding pictures and edits.
The dedicated compatibility handlers, file view and feeds occupied about
24 kB of source, including 2.9 kB for the two feeds. This excludes shared
history, route integration and import scripts. The link and missing-file
indexes used 127 kB. The public picture download was 1.56 GB compressed.

To reproduce it from a clean archive with Node 24 and Bun 1.4.4, run the
following from the repository root. The native libraries match the build
machine. Build on Linux x64 for a Linux x64 VPS.

```sh
work=$(mktemp -d)
git archive HEAD | tar -xf - -C "$work"
cd "$work"
bun install --frozen-lockfile
(cd scripts/wiki && bun install --frozen-lockfile)
bash scripts/ci/standalone.sh
```

Keep `dist/dykkepedia.tar.gz` private. Next creates signing keys during a
build. Push and PR jobs discard it. To collect an operator build, generate
an [age](https://github.com/FiloSottile/age) key offline and store only its
public recipient (`age1…`) as the repository variable
`DYKKEPEDIA_RELEASE_RECIPIENT`. Run **Check and package** manually on the
reviewed develop commit. Confirm the SHA and the run's origin before using
the seven-day encrypted artifact. Without that variable the run only tests.
Decrypt privately with `age -d -i KEY -o dykkepedia.tar.gz dykkepedia.tar.gz.age`.
No SSH key, cloud token or private decryption key belongs in this workflow.

## Serve one release

Start with a supported, patched OS and a named operator for security updates,
monitoring, backups and restores. Check the existing machine before reusing it.
Test beside the running wiki on an isolated host. Install a current Node 24
LTS build. Extract the archive once per release, owned by the operator and
readable by the unprivileged `dykkepedia` service user. Give that user write
access to `.next/cache` and `.next/server/route-cache` in the release, creating
both directories first. Keep code read-only. Point `/srv/dykkepedia/current`
at that directory.

Use a private, root-readable `/etc/dykkepedia.env` outside the release.
Set `DYKKEPEDIA_ORIGIN` to the intended HTTPS origin without a trailing slash,
`MODERATION_TOKEN` to a random secret, and `MET_USER_AGENT` to the service
contact. Set `PORT=3100`. Keep indexing off. This package has accounts
disabled at build time. Choose one storage setup.

- **Turso** — set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. The same database
  serves media and edits unless separate `EDITS_DATABASE_URL` and
  `EDITS_AUTH_TOKEN` are provided.
- **One server with local SQLite** — set
  `TURSO_DATABASE_URL=file:/var/lib/dykkepedia/media.sqlite` for the
  [public pictures](../README.md#run-it-locally) and
  `EDITS_DATABASE_URL=file:/var/lib/dykkepedia/edits.sqlite` for a distinct
  private database. Both files must exist. An empty edits file is suitable
  only for a new test. Keep the private file and its directory writable by
  the service. Migrate existing visitor data separately before any switch.

### Concurrent edits

Use one Node process and a local disk. SQLite permits
[one writer at a time](https://sqlite.org/lang_transaction.html). The
[database wrapper](../lib/db.ts) queues local operations across route bundles
so a synchronous lock wait cannot block the JavaScript that commits a write.
The five-second busy timeout on each new connection covers short locks
held by other processes. Keep image processing and network calls outside
transactions. Turso calls bypass the queue. Picture reads use a separate file.

On 17 December 2026 two overlapping saves reproduced a lock error before
this change. The [regression test](../tests/sqlite-writes.test.ts) saves 16
independent edits alongside votes and check-ins. For 16 edits of the same
revision, one wins and 15 report a conflict. The extracted server also handled
105 mixed requests at each of 16 and 32 concurrent clients on a development
machine. Both runs passed integrity checks without lock errors. Repeat on
the actual disk and monitor failed saves and write latency. Revisit storage
if writes consistently queue or more than one server needs to write.

Keep the default rollback journal for now. Our local libSQL build reported
SQLite 3.45.1. Before enabling WAL, confirm the
[WAL-reset fix](https://www.sqlite.org/wal.html#walreset) in every writer and
checkpoint process. A backport in this driver has not been verified.

### Service

Example systemd service with Node installed at `/usr/bin/node`. For SQLite
also grant write access to its private directory using `ReadWritePaths`.

```ini
[Unit]
Description=Dykkepedia
After=network-online.target

[Service]
User=dykkepedia
WorkingDirectory=/srv/dykkepedia/current
EnvironmentFile=/etc/dykkepedia.env
ExecStart=/usr/bin/node serve.mjs
Restart=on-failure
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/srv/dykkepedia/current/.next/cache /srv/dykkepedia/current/.next/server/route-cache

[Install]
WantedBy=multi-user.target
```

## Keep the proxy boundary

`serve.mjs` binds to loopback. Only the HTTPS [reverse proxy](https://nextjs.org/docs/app/guides/self-hosting)
should be public. Reject unknown hosts, preserve the original URI and replace
forwarded headers. Never trust a client-provided country or IP. A direct
Nginx example follows. It assumes the [GeoIP2 module](https://github.com/leev/ngx_http_geoip2_module)
and a maintained country database. Behind another proxy, accept real client
addresses only from the provider's verified network ranges.

```nginx
# In http
geoip2 /var/lib/GeoIP/GeoLite2-Country.mmdb {
    $dykkepedia_country default=ZZ country iso_code;
}
map $request_method $write_client {
    GET "";
    HEAD "";
    default $binary_remote_addr;
}
limit_req_zone $write_client zone=writes:10m rate=5r/s;

# In the TLS server for the approved hostnames
location / {
    client_max_body_size 5m;
    limit_req zone=writes burst=15 nodelay;
    limit_req_status 429;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Dykkepedia-Country $dykkepedia_country;
    proxy_set_header X-Vercel-IP-Country "";
    proxy_pass http://127.0.0.1:3100;
}
```

Use a path-only access log without query strings or cookies. Reads remain
public. Unknown countries cannot submit changes. Test a Norwegian write,
a foreign refusal, moderation and a missing country before launch. If
opening editing worldwide later, decide on abuse protection and moderator
coverage first. The application limits are process-local.

For an upgrade, check [private backups](maintenance.md#production), start a
fresh extraction, verify readiness and allow one writable origin. To roll
back, pause writes and preserve new data. Check schema compatibility, then
start a clean extraction of the previous release with the current database.
Reusing a stale page cache can hide recent edits. Follow the
[domain checks](cutover-risk.md) separately.
