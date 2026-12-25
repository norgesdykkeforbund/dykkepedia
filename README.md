# Dykkepedia

Dykkepedia er et kart og en wiki over dykkesteder, vrak, dykkeklubber og
dykkebutikker i Norge. Dykkepedia ble startet i 2008, og dette er neste
versjon. Sidene, bildene og den bevarte historikken fra forrige versjon av
Dykkepedia er med videre. Alle kan lese <https://46.101.232.190>.
Du må være i Norge for å redigere eller sende inn bidrag.

Koden er fri programvare under AGPL-3.0. Innholdet, tekst og bilder, er under
CC BY-NC-SA 3.0, slik det har vært i tidligere versjoner av Dykkepedia. Navnet
og logoen er ikke en del av noen av lisensene. Se [NOTICE.md](NOTICE.md).

Vil du rette eller legge til et dykkested, gjør du det på siden selv. Bidrag
til koden er velkomne: se [CONTRIBUTING.md](CONTRIBUTING.md). Sikkerhetsfeil
meldes privat: se [SECURITY.md](SECURITY.md).

---

## What it is

Dykkepedia is a map and wiki of Norwegian dive sites, wrecks, dive clubs and
shops. It began in 2008. This version carries forward pages, pictures and
surviving edit history from the MediaWiki site at dykkepedia.com.
The main interface is in Norwegian bokmål.

- A map of every place, with sea depth from Kartverket up close.
- Place pages with facts, pictures, conditions (weather and sea forecast,
  tides, recent sea temperature) and drive time from the nearest towns.
- On-page editing, discussions and read-only contributor profiles. Readers
  can compare archived revisions and restore versions saved in v2.
- Check-ins with photos, votes and comments, a feedback form, and a
  moderation page for the people who run the site.

Feedback goes to the private queue at `/moderering`. The site sends no email
notification. See [feedback](docs/feedback.md) for the submission flow and
the [compatibility review](docs/wiki-compatibility.md) for migration gaps.

The live site is <https://46.101.232.190> (the address may change).
Anyone may read it, but it can only be edited from Norway (`proxy.ts`); from
elsewhere the editing pages show a short notice. Running it locally has no
such limit.

## Stack

- [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript, Tailwind CSS
- [Bun](https://bun.sh) for packages and scripts, Vitest for tests
- Separate SQLite files for imported pictures and private contributions
- [MapLibre GL JS](https://maplibre.org) for the map, [Tiptap](https://tiptap.dev) for the editor
- [Standalone Node server](docs/self-hosting.md) behind Nginx on Debian

## Run it locally

Use Node.js 24 LTS and Bun. CI uses Bun 1.4.4. The import tools have
a separate lockfile and are needed for the full checks.

```sh
bun install --frozen-lockfile
(cd scripts/wiki && bun install --frozen-lockfile)
bun run dev
```

Then open <http://localhost:3000>. The development command binds to loopback.
With a local edits database and no regular accounts, choose “Logg inn som
lokal moderator” at /konto for an eight-hour development session. The
dedicated test identity is reused across logins. Never expose this development
server through a tunnel or public proxy.

No environment variables are needed. Without them the site reads its pages
from `content/`, and keeps everything visitors write (edits, votes, comments,
check-ins, feedback) in `data/edits.sqlite`, created on first use. The
variables, all optional locally, are listed with their meaning in
[`.env.example`](.env.example); copy it to `.env.local` to set them. See
[accounts and roles](docs/accounts.md) to try passkeys, local recovery mail
and admin access to `/moderering`. Anonymous editing remains available.

Picture bytes are not in the repository (see "Data"). To have them, download
the public data dump and put it where the site looks for pictures:

```sh
repo=norgesdykkeforbund/dykkepedia
tag=$(gh release view -R "$repo" --json tagName --jq .tagName)
gh release download "$tag" -R "$repo" -p 'dykkepedia-data-*.sqlite.zst*'
shasum -a 256 -c "dykkepedia-$tag.sqlite.zst.sha256" &&
  zstd -d "dykkepedia-$tag.sqlite.zst" -o data/dykkepedia.sqlite
```

Without it the pages, map, search, history and editor work, but pictures don't
load: the `/media/...` route has no `media_files` table to read from.

## Data

- `content/docs.json`: every imported page as a structured document
  (`lib/doc/page-doc.ts`). Edits made on the site are stored in the
  database's `revisions` table and laid over these documents when a page is
  rendered (`lib/content/live.ts`).
- `content/archive/`: what the earlier version of Dykkepedia had besides its
  pages' current text: page histories, older versions, discussions,
  contributors and their user pages, project pages, and facts about every
  picture.
- `content/media.json`, `redirects.json`, `display-copies.json`: indexes of
  pictures, old page names and resized picture copies.
- `content/enrichment.json`: county, municipality and drive times for the
  imported places (`bun run content:enrich`, from Geonorge and OSRM).
- Pictures: their bytes are in the database's `media_files` table (locally
  `data/dykkepedia.sqlite`).
- `lib/db.ts` creates the tables for what visitors write on first use.

The monthly [public data dump](https://github.com/norgesdykkeforbund/dykkepedia/releases/latest) (releases `data-<date>`, about 1.6 GB as one SQLite
file) holds what the site keeps in its database and shows to anyone: every
picture of the earlier version, with its camera metadata removed, and the
versions, votes, comments, check-ins and pictures saved on the site, without
visitor ids, feedback to the maintainers or anything hidden. Its `about`
table says when and from what it was made; `scripts/data/public-dump.ts`
makes it and lists what is left out. Licence: as the content (NOTICE.md).

Maintainers can request access to the private archive for import work.
It contains original wikitext, account details, IP addresses and picture
metadata. See [MediaWiki sync](docs/old-wiki-sync.md). Production excludes
`data/` and `scripts/`.

See [Code Mode MCP and WebMCP](docs/webmcp.md) for read-only agent access to the public wiki.

## Developer access

Public, read-only access for developers and agents needs no login:

- `GET /api/v1/...` — the versioned public read API (pages, page, text, Markdown, photos, nearby, conditions), with filtering, pagination and fair-use quotas
- `/openapi.json` — the OpenAPI 3.1 document for the API
- `/data/dive-sites.geojson` — bulk export of every positioned page as GeoJSON; `/data/README.md` is the data dictionary (fields, quotas, licence)
- `/mcp` — the remote MCP server (Streamable HTTP) with explicit read tools and a sandboxed code mode
- WebMCP — compatible browsers discover `search_dykkepedia` while the wiki is open
- `/developers` — the developer portal with examples, the fair-use policy and licensing; `/llms.txt` summarizes the same and is advertised from every response with `Link: rel="describedby"` and from HTML pages with `<link rel="describedby">`; each wiki page also advertises its Markdown version at `/wiki/<slug>.md` with `rel="alternate" type="text/markdown"`

Quotas and the global capacity cap are configured with the `PUBLIC_API_*` variables in
`.env.example`; the limits live in `lib/public-api/limits.ts`.

## Checks

```sh
bun run typecheck
bun run lint
bun run test
bun run content:check   # when content/ or the document model changes
```

`bun run build` makes a production build. [GitHub Actions](.github/workflows/ci.yml)
also checks both lockfiles and tests a standalone Linux package against
disposable data. It has no deployment credentials.

## Deploying

Maintainers activate reviewed Linux packages with `scripts/deploy.sh --droplet`. Check the
[roadmap](docs/roadmap-2026-12.md) for holds and follow the
[backup and deployment procedure](docs/maintenance.md#production). See
[self-hosting](docs/self-hosting.md) for building, testing and moving a
release to a Debian VPS.

## Licence

- Code: [GNU Affero General Public License v3.0 only](LICENSE). If you run
  a modified version for others over a network, offer them its source.
- Content (`content/`, and the pictures and edits in the database):
  [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/deed.no),
  credited to its writers through each page's history.
- The Dykkepedia name and logo are not licensed for reuse.

[NOTICE.md](NOTICE.md) has the details, including the licences of the
software, fonts and data services the site uses.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately,
as described in [SECURITY.md](SECURITY.md).
