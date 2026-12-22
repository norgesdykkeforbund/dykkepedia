# Old wiki sync

## Goal

Forget nothing from dykkepedia.com, and keep in step with it until it is switched off. The site was built from an export of about 19 April 2026 that held only each page's newest text; history, discussion, user, category and other pages were left out, and people kept editing the old wiki afterwards (56 edits by 2026-12-05: two new places, Møllesteinvraket and Vannledningen i Omsundet; 15 new pictures; changes to Kongstind, Radbod, Octopus Dykkerklubb, Veterandykk, Katja and the front page).

## Steps

1. Done (2026-12-05, ddc7bd9). `bun scripts/wiki/fetch.ts` fetches every page in every namespace, every revision with its text, every file's details and the bytes of files we lack, into `data/dykkepedia-com/`. Re-running fetches only what is new. Archive: release `old-wiki-2026-12-05` (56 MB zip, SHA-256 108c474d…53e6b1), in the private repository `studentenesundervannsklubb/dykkepedia-arkiv`: available to maintainers on request.
2. Done (2026-12-05). The wikitext converter is restored from `47b4830^` under `scripts/wiki/` (`build-content.ts`, `migrate-to-docs.ts`, `lib/`; its own `package.json` for `katex` and `image-size`). It writes only to `$WIKI_OUT`. From an unchanged copy of the database it gives `content/docs.json` exactly, except the six lake sites of e158cdd; `redirects.json` and `media.json` come out byte-identical.
3. Done (2026-12-05). `bun scripts/wiki/sync.ts` sets each main page to its newest old-wiki text in a scratch copy of the database, adds new pages and fetched files, converts, and takes into `content/` only the pages the old wiki changed (plus `redirects.json`, `media.json`). `bun scripts/wiki/push-media.ts` (local) and with `MEDIA_URL`/`MEDIA_TOKEN` (Turso) add the new pictures' bytes. Run after every fetch until the old wiki is switched off; the script asks production's `revisions` table (through the `turso` CLI, read-only) which pages were edited on this site and leaves those alone. Then `bun scripts/wiki/history.ts` rewrites the page histories in `content/archive/` (`docs/page-history.md`).
4. Convert the other namespaces (discussion, user, project, category, file description pages) into `content/archive/` for read-only pages.

## Checks

- Step 1: a second fetch reports "0 new revisions, 0 new files".
- Step 2: regenerating from an unchanged copy of `data/dykkepedia.sqlite` gives `content/docs.json` except the six lake sites hand-fixed in e158cdd. Every other difference is explained before going on.
- Step 3: `bun run content:check` passes (checked 2026-12-05); `/wiki/Møllesteinvraket` and `/wiki/Vannledningen_i_Omsundet` render; `/wiki/Kongstind` shows its new pictures.

## Decisions

- 2026-12-05. Archive raw, convert separately: the fetch stores what the API returns; conversion reads the archive and can be re-run without refetching.
- 2026-12-05. The converter lives under `scripts/wiki/`, not `lib/`: the site no longer reads wikitext (decided 2026-12-03), and `scripts/` is not deployed.
- 2026-12-05. A page edited on this site since import is not overwritten by a newer old-wiki version; the sync reports it for a person to merge. The site lays its own revisions over `docs.json`, so a baseline change there would be invisible. In production only `Helleneset` has a site revision.
- 2026-12-05. Files are matched by SHA-1, not by name or date.
- 2026-12-05. IP addresses stay in the raw archive but are never shown; such edits show as "anonym".
- 2026-12-05 (owner). The raw archive is not in git: `revisions.jsonl` and `files/` are gitignored, and the whole folder goes as a zip onto a release `old-wiki-<date>`. Git LFS would keep every re-run forever. ~~The small metadata files stay committed.~~
- 2026-12-05, later (owner; publication review, finding 1). The small metadata files leave git too, and the history: `data/dykkepedia-com/` is gitignored as a whole. Reason: they hold personal data in raw metadata (6 anonymous editors' IP addresses, the 137 current accounts, photographers' names, e-mail addresses, a phone number and photo positions in camera metadata), and the repository is to go public. The site never reads them; only `scripts/wiki/` does, and it needs the private archive anyway. The six files as they were in git (6083776) are on the release `old-wiki-2026-12-05` in `studentenesundervannsklubb/dykkepedia-arkiv` as `dykkepedia-com-metadata-6083776-2026-12-05.tar.zst`, beside the zip; maintainers get both with `gh release download old-wiki-2026-12-05 -R studentenesundervannsklubb/dykkepedia-arkiv` and unpack them into `data/dykkepedia-com/`, or run `fetch.ts` again while the old wiki is online. `data/.gitkeep` keeps the `data/` folder in fresh clones, since libsql can't create `data/edits.sqlite` without it.

## Discoveries

- 2026-12-05 sync: 2 new pages, 6 changed (Forside, Katja, Kongstind, Octopus Dykkerklubb, Radbod, Veterandykk), 15 pictures; no page renamed or deleted on the old wiki; none of them edited on this site. Kongstind and Octopus Dykkerklubb got new coordinates there.
- The old wiki's page IDs equal the archive's `pages.id` for all 1,464 imported main pages, so pages are matched by ID.
- Picture paths are stored decoded (`images/9/9e/Møllestein1X,_….jpg`): the media route decodes the request path before the lookup.
- The old wiki has 137 accounts now (`users.json`), all registered in 2023 or later; 27 of the 229 names in the history still have one.

- dykkepedia.no is a parked domain now; the wiki runs at dykkepedia.com (MediaWiki 1.39.2), API at `https://dykkepedia.com/mediawiki/api.php`. File URLs come as http; https works.
- The old wiki itself kept only one version per page from before its 2023 upgrade (all 1,466 main pages have exactly one pre-2023 revision). Fuller history exists only in a pre-2023 database backup, if anyone has one.
- Revisions imported in that upgrade carry the original user name with a ">" prefix and are flagged anonymous; they are not. 227 people once the prefix, maintenance accounts, two spam accounts and six IP addresses are taken out.
- 2,051 of 2,097 files were re-uploaded by "Maintenance script" in 2023; the first editor of each file's description page is the original uploader (known for 2,056 of 2,061 pre-2023 files).
- The export held the newest text: for all 60 main pages with several revisions before it, `pages.updated_at` and the byte size match the newest revision.
- 15 of the 2,097 files were not among our stored bytes, all uploaded after the export.
- The licence dykkepedia.com stated (footer, 2021) was CC BY-NC-SA 3.0 "med mindre annet er spesifikt angitt"; the wiki running now states none.

## Reference

The removed pipeline (commit 47b4830): `scripts/build-content.ts` read `pages` and `media_files` from the archive database and, through `lib/content/build-page.ts`, `lib/content/normalize.ts` and `lib/wikitext/*`, wrote `content/pages.json`; `scripts/migrate-to-docs.ts` turned that into `content/docs.json` with `docFromDetail` (still in `lib/doc/page-doc.ts`). Namespaces: 0 main, 1 discussion, 2 user, 3 user discussion, 4 project, 6 file, 8 interface, 10 template, 14 category; the old importer stored 0–11 but never 12–15, 102 or 112.

## Capture dates in SQLite

Before the next `push-media.ts`, back up the target and populate
`media_files.taken_at` on each media database. Preview with a read-only token
for Turso. Supply a write token only for the approved migration.

```sh
export MEDIA_URL="file:$PWD/data/dykkepedia.sqlite"  # or libsql://… with MEDIA_TOKEN
bun scripts/data/capture-dates.ts
bun scripts/data/capture-dates.ts --apply
bun scripts/data/capture-dates.ts
```

Check missing paths and resolve conflicts. A completed run reports zero
remaining dates to fill. The migration only adds a nullable column and fills
empty values on matching original paths. It can resume after an interruption.
It uses the same public picture index as the timeline, so it also works on a
scrubbed media download. It never transfers image bytes. On 2026-12-22,
reading the local original files reproduced all 786 dates in the index
across 2,097 image paths.

New imports extract the camera's local DateTimeOriginal, with XMP original
or creation date as fallback. Rerun `bun scripts/wiki/build-files.ts` on
the private originals to update the picture index after importing. Public
dumps include only dates from that index for archived files and strip
embedded metadata from archived and visitor pictures. Visitor pictures use
`checkin_photos.taken_at` and `page_pictures.taken_at`. An unknown capture
date stays null. A scan date, upload time or dive date cannot establish
when a wreck was photographed.
