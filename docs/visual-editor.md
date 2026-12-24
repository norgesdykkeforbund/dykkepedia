# Editing on the page itself

Roadmap item 9 (`docs/roadmap-2026-12.md`). The owner's decision of 2026-12-03: "edit on the page itself".

## Goal

Rediger shows the page in its own layout, and everything is edited where it stands: the text of each section under its heading, the key facts in their cells, the warning inside its callout, the tags as chips, the picture in the title band, the position and contact in the side column, and the fact rows in their tables. This replaces the separate facts form and the preview. Every kind of page: places (dive site, wreck, club, shop), articles and discussions (text only). What stays: the page document (`lib/doc/page-doc.ts`), the check before saving (`lib/doc/validate.ts`), the save API (append-only versions, 409 on a stale parent), the round-trip check, the section editors (Tiptap) with footnotes, tables, galleries and formulas, the position map, «Hva endret du?», the honeypot and the guards.

New pictures go into a page's text and galleries with the check-ins' upload (`components/upload/`, `lib/upload/`), stored as page pictures (`page_pictures`, `lib/page-pictures.ts`) with a required «Foto» name and the site's licence, and can be hidden in `/moderering`.

## Read-to-edit transition · 2026-12-17

The owner asked for a stationary page when entering edit mode. The edit
route passes editable regions to the same server views as the reading
route. Keep scroll position, show controls at the bottom and expand
fields on activation. The new-page form still shows all fields up front.
An introduction and its body can be edited on either side of a mobile
map. They are saved in one section with a shared footnote sequence.

Verify Rediger at 390 and 1280 px in Chromium. On Helleneset the top of
the facts used to move from 395 to 801 px on mobile and 341 to 713 px
on desktop. The measured change is now zero at both widths. Check the
title, picture, first facts and introduction on Spring, Plura and SUB-BSI
as well. Test typing in both regions, opening other fields and canceling
from the save dialog. Check the no-image layout on Achilles, an article
on CMAS and a discussion on Diskusjon:Afrika. A regression test in
`tests/edit-state.test.ts` covers edits and footnotes spanning the map.

2026-12-17. The owner wanted a more prominent main picture. Let the
framed picture use its natural aspect ratio up to 34% of a phone header
and 38% on larger screens. Helleneset measures 122 px wide at 390 px
and 220 px at 1280 px in both modes. Its facts start at 395 and 458 px
respectively after this change.

## Place facts · 2026-12-17

The owner wanted the old infobox information within reach while keeping
Rediger stationary. One facts panel holds all visible groups and marine
life. It sits below the desktop map and folds below key facts on smaller
screens. The slug layout shares its state across route changes. Keep the
fields mounted when folded to preserve pending edits. Pages without
visible rows omit the panel.

Browser checks at 390 and 1280 px covered Spring, Alverstraumen,
Herdlesundet, Arendal Undervannsklubb, Ålesund Dykkersenter and the
empty cases Helleneset and Bounty. On Spring, follow #fakta, enter
Rediger, type in a fact and fold and expand the panel. Check Innhold
after activating the article editor. ProseMirror decorations track
saved heading targets without persisting IDs. A review of 14 pages also
found the clipped Butikker chip. All four map filters fit at the tested
widths from 320 to 768 px.

## Checks

- `bun run typecheck`, `bun run lint`, `bun run test` (`tests/edit-state.test.ts`: fact row ids are stable and unique, and the round trip is unchanged), `bun run content:check` (1287 pages, 0 differences through the save check).
- In a browser (2026-12-05, Chromium via Playwright, dev server, `data/edits.sqlite`):
  - Untouched, Lagre stays off on Kongstind, ABC-utstyr, Bergen dykkeklubb and Diskusjon:Afrika at 1280 and 390 px. The real editors (not only the pure round trip) give back the page they were given.
  - Kongstind (wreck, 1280): text added in «Dykket», Dybde changed to 36–45 m in its panel, a new row «Sikt» in Annet, saved with a summary; after reload all three show, and Historikk has the entry.
  - Bergen dykkeklubb (club, 390): text in «Om klubben», Telefon, Trimix ticked; saved, shown after reload, in Historikk.
  - ABC-utstyr (article, 1280) and Diskusjon:Afrika (discussion, 390): text added, saved, shown after reload, in Historikk.
  - Two tabs open on the same version: the second save gets "Siden er endret etter at du begynte å redigere." and stays in the editor, also when the dev server refreshes the page data in that tab.
  - A link clicked with unsaved changes asks "Endringene dine er ikke lagret. Vil du forlate siden likevel?"; dismissing stays.
  - A new dive site from `/ny` (390): name and position, then the page layout; text written, «Lag siden», the page exists.
  - Pictures: on Kongstind (1280) the iPhone test photo put into «Dykket» with «Foto» and a caption, and the Canon one added to the page's gallery; saved, shown after reload with «Foto: …» under them and in the photo timeline, enlarged in the lightbox as stored, in Historikk. The same on ABC-utstyr at 390 px (the panel is a sheet from the bottom). Hidden in `/moderering`: the file went to 404, the page and the editor showed it no more, and a text change still saved.
  - Screenshots in the scratchpad, `shots/agent-i/` (`edit2-*` untouched editors, `flow-*` the edits above, `new-*` a new page, `pictures-*` the upload and hiding).
- `tests/page-pictures.test.ts` runs the routes against a throwaway database: a waiting picture served only to its uploader and never cached; saved with size and «Foto» from the stored picture, whatever the browser sent; refused when it is another visitor's waiting picture, another page's, or missing; added to a gallery the page has, or as a new gallery, but no archive picture smuggled in beside it; hidden: 404 for everyone, gone from the page and its document, the page still saves, a save putting it back refused; waiting pictures swept after a day, saved ones kept.

## Decisions

- 2026-12-05. Rediger stays its own route, `/wiki/<side>/rediger`, showing the page's layout in edit mode, rather than switching the page itself into edit mode. Page views are static and cached, and the editor needs the newest version, its id and every page's title for links; the existing links and the history's restore point there too. Readers never load the editor.
- 2026-12-05. The layouts are shared, not copied: `components/detail/entry-layout.tsx` and `article-layout.tsx` hold the page frame (title, breadcrumbs, the two columns), the key-fact cells, the warnings and the fact groups. The reading views and the editor fill the same slots, so a change to the page's layout changes both. These modules stay free of editor code and of server-only imports.
- 2026-12-05. Level, depth and access open a panel under their row (full width, on a phone too) instead of editing inside the cell: their choices (seven level chips, two numbers and a box, two boxes) do not fit a cell 170 px wide. Parking and «Merknader» are edited in place as formatted text. Drive time and walk are not typed: they are worked out from the position on save, and say so when the position has moved.
- 2026-12-05. Fact rows keep their place: a row stays in its table while edited, and a row added under a table gets that table's usual names offered (`datalist`); it goes where its name belongs when saved. Rows have ids that do not change when others are added or removed (`k:<key>`, `n:<uuid>`), so each row's editor keeps its text.
- 2026-12-05. On a phone the page's order is kept: key facts, then the map and contact, then the text and the fact tables, as the page itself shows them at 390 px.
- 2026-12-05. The page's picture moved from the side column to the title band at the top (page design, roadmap item 21), in the reader and the editor alike: `HeroEditor` sits in the shells' `hero` slot and takes the page's shape (`heroFrame` in `components/detail/parts.tsx`): a big landscape photo across the band, anything smaller shown whole beside the title.
- 2026-12-05. The edit bar sits under the site header and stays there: «Redigerer», Avbryt, Lagre, and the formatting tools for the text being written in (on a phone only while writing). Lagre opens «Hva endret du?» with the licence line; ⌘S / Ctrl+S opens it too. Lagre is off until something changed: any edit lights it at once, and a comparison of the whole document when typing pauses turns it off again if the page is back as it was.
- 2026-12-05. Leaving with unsaved changes asks first: closing or reloading the tab (the browser's own question), and a click on a link on the page. The browser's back button is not caught.
- 2026-12-05. The document and version being edited are kept from when editing started. The dev server refreshed the page data in an open editor after another tab saved, which would have sent the newer version's id with the older text, overwriting instead of getting the 409.
- 2026-12-05. Facts the page does not show keep their stored values: the typed wreck facts, hidden fact rows, an article's fact rows and notes. `json` falls back to the value the page was opened with (`lib/doc/edit-state.ts`).
- 2026-12-05. No preview: the page being edited is the preview. The API's preview branch is kept but not used by the editor.
- 2026-12-24. The formatting tools dock at the top inside the text box being written in (owner: «i want the tiptap editor to appear inside the actual text box, not as a footer») instead of sitting in the fixed bottom bar, which keeps «Redigerer», Avbryt and Lagre. Each box mounts its own toolbar while it has focus (`components/edit/text-editor.tsx`), so a picture's caption in the text gets its own rather than the section's; focus in a nested box does not activate the outer one. A section draws its own frame only while focused, and its per-block frames step back then (`app/globals.css`); a line's frame is still drawn by the caller. Readers never load the editor, so none of this shows on the reading pages.
- 2026-12-24. Paragraph joins and missing-media notes in the imported text are curated by the owner page by page and applied as transparent data fixes: entries in `scripts/wiki/lib/hand-fixes.ts`, applied to `content/docs.json` by `scripts/wiki/apply-hand-fixes.ts` (idempotent, exact text guards) and re-applied to fresh converter output by `scripts/wiki/reconvert.ts`. No revision is saved, so nothing appears in a page's history. Fixes so far: Gisund Dykkerklubb's «Info» (sentences merged, logo note dropped); three source-split sentences joined (Divestore_Gylte_Dykkersenter_AS, Helleneset, Trellevika); notes on Kleppesjøen (photographer credits kept, label dropped), Short_Sunderland (model description kept, label dropped), Bremsund (notes dropped, map labels kept separate), Moloen and Skaddene (notes dropped). A pattern investigation found 98.4% of paragraph boundaries are blank lines in the wiki source itself, so no automatic merging rule is safe (about 99% false positives); converter fixes for standalone `<br>` lines and trailing thumbnails were reviewed as a `reconvert` dry run and applied 2026-12-24 (seven pages: Bruarøy_båtrampe, Nippfjære, Nippflo, Osøyro, Skiphelle, Spiro_Dykkeklubb, Ranfjorden_(Mo_i_Rana) — whose trailing thumbnails now follow their prose and pair into two galleries).

### New pictures

- 2026-12-05. A table of their own, `page_pictures`, not `checkin_photos` or `media_files`: check-in photos belong to a comment and are swept with it, and `media_files` holds the old wiki's archive, served from `/media/` as immutable for a year and through the image resizer, which would outlive hiding. The rows are like check-in photos (both sizes, «Foto», GPS kept or not, hidden), with `revision_id` for the first saved version that uses the picture instead of a comment. Bytes in the row, as for check-ins. **A deploy creates the table on first use; back up the visitor tables first.**
- 2026-12-05. Same upload, checks and limits as check-ins: the server side moved to `lib/upload/receive.ts`, used by both routes, and the hourly per-visitor and daily site-wide limits count both tables together (300 MB a day in all).
- 2026-12-05. A picture is uploaded before the page is saved (`POST /api/pages/:slug/sidebilder`) and waits under the uploader's cookie. While waiting it is served only to them, `private, no-store`, so the editor can show it; saving claims it in the version's transaction (`claimPictures`), after which it is served to everyone like check-in photos (`/bilder/side/:id/liten.jpg`, `stor.jpg`, one minute in the browser, two in Vercel's CDN, never through `/_next/image`). Waiting pictures are swept after a day; saved ones never.
- 2026-12-05. In the document an uploaded picture is an `ImageRef` with `upload: <id>` and no `src`, so code that only knows archive pictures skips it rather than pointing it at `/media/`. Its `file` is `side-<id>.jpg`, unique, so the history comparison tells pictures apart.
- 2026-12-05. The save check (`lib/doc/validate.ts`) accepts an uploaded picture only when it is this page's, not hidden, and either saved before or uploaded by this visitor and waiting (`usablePictures`), and rebuilds it from the stored row: size and «Foto» never come from the browser; the caption does, checked as text. One picture stands alone, several make a new gallery, and uploads may join a gallery the page has: a gallery is compared without its uploads, so the page's own pictures in it still cannot change. Since 2026-12-06 a gallery's archive pictures can change too, each rebuilt from the archive's index (`docs/full-editing.md`).
- 2026-12-05. Hiding works on the page as stored: `getLivePage` leaves hidden uploads out of both the document and the built page, for readers and the editor, and hiding rebuilds the page's cache. The validation base then never holds them, so the page still saves; a save sent with one in it is refused. A page saved while a picture is hidden is stored without it, so «Vis bildet» brings it back only if nobody saved meanwhile (the text in `/moderering` says so). Older versions in the history still name it; its file is 404 there too.
- 2026-12-05. Not on a new page (it has no slug for the upload until saved) and not in discussions. The main picture can still only be kept or removed; new pictures go into the text. Both change with `docs/full-editing.md` (2026-12-06): uploads on a new page, and a main picture chosen or uploaded.
- 2026-12-05. The «Foto» name shows under an uploaded picture («Testbilde · Foto: Kari»), and the lightbox shows the same line. The caption of an uploaded picture is plain text, edited in a field under it in the editor; archive pictures keep their captions as they are. Since 2026-12-06 every picture's caption, uploaded or not, is edited with formatting in its card (`docs/full-editing.md`).
- 2026-12-05. In a place's photo timeline («Bilder») an uploaded picture is dated like a check-in photo: «Tatt …» by the camera, else «Lastet opp …» (`pictureDates`, read when the page is built). The dates stay out of the page document.

## Discoveries

- 2026-12-05. Tailwind's `prose` does not apply again inside `not-prose`, so the section headings in the editor are styled like the page's `SectionHeading` explicitly.
- 2026-12-05. A placeholder drawn with `float` and `height: 0` spilled out of its box when it wrapped (narrow fact cells, phones); drawn after the empty line and pulled up by one line, the box grows with it.
- 2026-12-05. A Playwright run with a second tab open saw no question from the leave guard; with one tab it asks. Most likely Chrome holds back `confirm()` in a tab that is not in front (not confirmed further).
