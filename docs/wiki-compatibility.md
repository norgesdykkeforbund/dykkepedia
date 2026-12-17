# MediaWiki continuity review

Goal (2026-12-17). Check what a returning reader or contributor would lose if v2 took over the domain. Compare rendered pages, not just the word coverage in [wiki-coverage.md](wiki-coverage.md).

## Findings from both public sites

- All 17 distinct pages in the two recent lists on [Forside](https://dykkepedia.com/wiki/Forside) opened at their /wiki paths in v2. Forside itself goes to /oversikt. The map and /siste-endringer split the landing page's functions. Team is linked from /om under Historie. It was absent from both search indexes and was not a direct link in the earlier front page's sidebar.
- Kategori:Vestlandet, Kategori:Vrak, Kategori:Dykkekurs, Hjelp:Hvordan_redigere and Dykkepedia.com:Personvern returned 200 on MediaWiki and 404 on v2. Generelle_forbehold returned 404 on both. A working overview filter is a possible destination, but check the category's prose and links first. The four query lists were retired by agreement on 6 December.
- Videolys retains three tables and three headings. Vestlandet retains nested regional headings and pictures. Old fragments like #Modeller_under_utvikling have changed to #modeller-under-utvikling. The regional page's googlemap markup already appeared as text on MediaWiki.
- Spring opened with an infobox and «Viktig» about private access and parking. V2 moves that section below history, diving and media under «Annet». The map and conditions occupy a separate column on desktop, with detailed facts below the prose. Compare SECTION_OUTLINES and the import grouping in lib/doc/page-doc.ts. Knowledge articles already have one free body.

## Decisions and release checks

2026-12-17, initial review. The initial comparison left stored documents unchanged. Let readers jump to sections on places as they can on articles. Only index the four public project pages from the archive. Hover previews and their containers must let the pointer through to the map. Tapped cards must still receive taps.

- At 1280 and 390 px, open Spring, expand Innhold and follow Viktig. The heading should clear the header. Check that the small map label and large map hover card cannot take pointer events and that tapping a marker still gives working controls.
- Search for Team in the header and Dykkepedia Team on /sok. Check the destination and the shorter copy on /bilder, /tilbakemelding, /sok, /ny and the position editor.
- Before cutover, preserve author order alongside structured map facts. Compare original heading order, warning placement, captions and fragment targets, including repeated headings, then test an editor round trip. Do not overwrite newer site revisions. Run the final [sync](old-wiki-sync.md) and reconcile conflicts. Check old index.php, oldid, file, category, help and special-page links. The current renderer does not run MediaWiki templates, semantic queries or wikitext edits. Account preferences, watchlists and the MediaWiki API need separate decisions.

## Spring pilot · 2026-12-17

The owner chose structured facts and a free body, starting with Spring only. Keep v2 navigation. Rebuilding the MediaWiki sidebar, category indexes and general meta pages is out of scope for launch.

- The initial pilot selected Spring by slug. Its stored “tekst” section determines the outline on read, edit, save, compare and search. Existing fixed documents keep their schema. The intro comes before the map on phones so the access notice is easier to reach.
- Compared with the 2017 revision, the pilot keeps all non-heading content blocks, brings back Bakgrunn and keeps Referanser with the two source entries. The two reference markers embedded in heading text are still represented by the source list. Map and forecast widgets stay in v2's standard panels.
- Verified all 16 original fragment targets in Chromium at 1360 and 390 px. Compare the menu and editor headings, facts and gallery captions. The pilot covered Spring only.
- Production revision 6 takes precedence over the imported page. Compared the public editor document with the prior import. The gallery in Dykking has its third picture moved to the front, and the redundant unreferenced notes array is empty. The local preview combines this order with the reimported body in a separate edits database. The public editor still returned that exact parent at release. The initial read path used document hashes. The general conversion below replaces it.

## Ordered imports and project pages · 2026-12-17

Goal: keep standard facts and author order across imports, preserve saved work and let admins maintain the project pages. New places start with the structured outline.

- Run `bun scripts/wiki/article-order.ts` with the maintainer archive and the latest revision export available. It compares every baseline with the prior fixed conversion or ordered import. Any mismatch blocks `--write`. The second run reported zero differences for 1,230 pages.
- Compared with the pilot, 1,055 more places use a free body. All facts, notes, timestamps and non-heading blocks survived. The order of non-heading blocks changed on 243 pages (122 dive sites, 115 wrecks, four clubs and two shops), including the placement of sources under Referanser. Check Begonia, Blücher, Roma and Bjorøy. Section aliases derive from headings and reference markers. Page widgets and repeated headings have distinct IDs.
- Compared the public editor documents linked from recent changes. Spring 6 retains the gallery order, Plura 7 retains the new lead, SUB-BSI 3 retains the edited paragraphs. In Helleneset 1 the writer moved the last section to «Lenker og kilder». Reprojecting that title reproduced the entire saved body exactly. The ordered version keeps that heading and the old #links fragment. Ambiguous moves retain the saved outline. Comparing all four showed identical non-heading blocks, fields and notes before and after reconciliation. No revision rows changed. New edits are stored in the displayed layout.
- The current /om article has its own first version in `lib/content/about.ts`. The level definitions, licence, credits, repository and contact panels remain part of the site. The four linked articles use `content/archive/project.json` for their first versions. All five use normal revisions. Test anonymous and member denial, attributed admin saves, conflict detection and restoration with `tests/project-pages.test.ts`. The local moderation exception does not grant page access.

## Cutover checks

1. Test certificates and redirects on the intended primary host and aliases before changing DNS. The owner confirmed dykkepedia.com. On 17 December both dykkepedia.com and www.dykkepedia.com passed HTTPS checks. Both roots led to https://dykkepedia.com/wiki/Forside. Both /wiki/Spring paths returned 200, with www retaining its hostname. Repeat on the new host and check path-preserving redirects. Check mail records and set DYKKEPEDIA_ORIGIN for club links.
2. Replay article, picture, revision and fragment URLs. Verify edge handling of PHP paths on the exact destination host. Check the [URL replay and indexing checks](cutover-risk.md) before launch.
3. Review privacy disclosures and contact details, original image metadata, moderation access and who checks the feedback queue. Check the current public media path against [publication review](publication-review.md) before indexing.
4. Rehearse a restore of visitor data and protect new writes during rollback. Test reading abroad and writing from Norway. Keep the earlier system privately recoverable. The owner chose the existing archive as the baseline.

## Accounts · 2026-12-17

The owner chose invite-only registration and mandatory passkeys. The [account implementation](accounts.md) stays local during this release. Email can recover a member account but cannot sign someone in on its own. People without passkey support can still contribute anonymously from Norway. Register production credentials on dykkepedia.com once approved. Verify real-device recovery, admin roles, attribution and claims separately.

The 5 December archive has 137 accounts and 226 public contributor profiles. Only 25 profile names exactly match an account name. The 2023 reinstall broke continuity. The local user export has neither verified contact addresses nor login secrets. Spesial:Versjon did not list OAuth on 17 December.

The local pilot uses manual review and reversible profile links. A future automated claim flow could use these checks. Reserve imported names and keep the archived credit separate from the editable profile. While MediaWiki runs, verify control of a current account via a server-checked challenge tied to its user ID. For earlier contributions require independent evidence of continuity and maintainer review. A reused name alone proves nothing. Use expiring, single-use challenges, limit attempts, log decisions privately, allow disputes and reversal, and leave unverifiable attribution untouched. Never put private recovery material into the public dump.

## Live release checks

2026-12-17. Released `c54b85c` to scuba-smoky.vercel.app only. No DNS,
production account, indexing or database configuration changes. All 54
sampled HTTP cases had the expected outcomes, including intentional errors.
The full [13,434-case replay](cutover-risk.md) ran locally.

- The previous 403s cleared. Checked /mediawiki/index.php, /index.php,
  /w/index.php, /wiki/index.php and /index.php5 with titles, IDs, a revision,
  a path suffix and both XML feeds. Checked file credits, original and
  thumbnail links, Unicode, slash titles, diffs, missing versions and 410.
- At 390 and 1280 px all 27 tested Spring IDs existed. The important notice
  cleared the header at both sizes. The title, facts, main image and first
  notice kept their measured positions and widths on entering edit mode.
  Also checked the historical Spring fragment, Helleneset, two access
  notices, Om, Dykkepedia Team, a file page and a missing PDF.
- The account page, account API and claim queue returned 404. Private
  moderation and feedback returned 401. Crawling was disallowed and the
  sitemap empty. No live submissions. Writes were tested in isolation.

2026-12-17. Released `499a416` to scuba-smoky.vercel.app. No DNS change
or schema migration. The Turso CLI was signed out. Compared the public
editor document with the reviewed parent and confirmed revision 6.
The hybrid preview matched the reconciled document. Checked 277 tests,
type checking, lint and the 1,283-page content check.

- Spring had all 16 original fragment targets and the saved gallery order.
  Viktig cleared the sticky header at 390 and 1280 px. Seven widths from
  313 to 1280 px kept search within the header without horizontal overflow.
- Both hover surfaces ignored pointer events. A touch opened Spring from its
  map card. Header and full search returned Dykkepedia Team, which opened.
- History, editor, new page, recent changes, feedback, images and the Om
  alias loaded. The account page, account API and claims API returned 404.
  Moderation requested a key. Private moderation and feedback returned 401
  when signed out. No live visitor data was submitted or modified.
