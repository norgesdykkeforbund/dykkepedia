# MediaWiki continuity review

Goal (2026-12-17). Check what a returning reader or contributor would lose if v2 took over the domain. Compare rendered pages, not just the word coverage in [wiki-coverage.md](wiki-coverage.md).

## Findings from both public sites

- All 17 distinct pages in the two recent lists on [Forside](https://dykkepedia.com/wiki/Forside) opened at their /wiki paths in v2. Forside itself goes to /oversikt. The map and /siste-endringer split the landing page's functions. Team is linked from /om under Historie. It was absent from both search indexes and was not a direct link in the earlier front page's sidebar.
- Kategori:Vestlandet, Kategori:Vrak, Kategori:Dykkekurs, Hjelp:Hvordan_redigere and Dykkepedia.com:Personvern returned 200 on MediaWiki and 404 on v2. Generelle_forbehold returned 404 on both. A working overview filter is a possible destination, but check the category's prose and links first. The four query lists were retired by agreement on 6 December.
- Videolys retains three tables and three headings. Vestlandet retains nested regional headings and pictures. Old fragments like #Modeller_under_utvikling have changed to #modeller-under-utvikling. The regional page's googlemap markup already appeared as text on MediaWiki.
- Spring opened with an infobox and «Viktig» about private access and parking. V2 moves that section below history, diving and media under «Annet». The map and conditions occupy a separate column on desktop, with detailed facts below the prose. Compare SECTION_OUTLINES and the import grouping in lib/doc/page-doc.ts. Knowledge articles already have one free body.

## Decisions and release checks

2026-12-17. Keep the stored documents unchanged in this review. Let readers jump to sections on places as they can on articles. Only index the four public project pages from the archive. Hover previews and their containers must let the pointer through to the map. Tapped cards must still receive taps.

- At 1280 and 390 px, open Spring, expand Innhold and follow Viktig. The heading should clear the header. Check that the small map label and large map hover card cannot take pointer events and that tapping a marker still gives working controls.
- Search for Team in the header and Dykkepedia Team on /sok. Check the destination and the shorter copy on /bilder, /tilbakemelding, /sok, /ny and the position editor.
- Before cutover, preserve author order alongside structured map facts. Compare original heading order, warning placement, captions and fragment targets, including repeated headings, then test an editor round trip. Do not overwrite newer site revisions. Run the final [sync](old-wiki-sync.md) and reconcile conflicts. Check old index.php, oldid, file, category, help and special-page links. The current renderer does not run MediaWiki templates, semantic queries or wikitext edits. Account preferences, watchlists and the MediaWiki API need separate decisions.

## Accounts (proposal only)

The 5 December archive has 137 accounts and 226 public contributor profiles. Only 25 profile names exactly match an account name. The 2023 reinstall broke continuity. The local user export has neither verified contact addresses nor login secrets. Spesial:Versjon did not list OAuth on 17 December.

Offer optional verified accounts. Reserve imported names and keep the archived credit separate from the editable profile. While MediaWiki runs, verify control of a current account via a server-checked challenge tied to its user ID. For earlier contributions require independent evidence of continuity and maintainer review. A reused name alone proves nothing. Use expiring, single-use challenges, limit attempts, log decisions privately, allow disputes and reversal, and leave unverifiable attribution untouched. Never put private recovery material into the public dump.
