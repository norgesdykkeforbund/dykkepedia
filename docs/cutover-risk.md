# dykkepedia.com cutover risk · 2026-12-17

**Hold DNS.** The article archive looks substantially intact. Old URLs can fail
or silently show a different version. Member access and recovery have only
been piloted locally. Keep MediaWiki recoverable until the checks below pass.

Compared public GETs on [MediaWiki](https://dykkepedia.com/wiki/Forside),
[deployed v2](https://scuba-smoky.vercel.app/oversikt) and local develop
207ea10 against the 5 December export. The local site has the generic ordered
import and a test edits database. The deployed site still has the Spring pilot.
Counts below describe exposure in the export. Only selected URLs were fetched.
There were no traffic logs to estimate visit frequency.

## Resolve before switching

### 1. Two writable sites and rollback · critical impact, untested recovery

The [live statistics](https://dykkepedia.com/mediawiki/api.php?action=query&meta=siteinfo&siprop=statistics&format=json)
reported 139 accounts against 137 at export. The recent-changes API returned
11 entries, including two user log events since export and no new article
edits in that window. This is insufficient to establish a complete delta.
V2 already has independent edits and new pages. A DNS rollback alone could
strand new edits, uploads and account changes.

- Rehearse restoring visitor tables and media into an isolated instance.
  Include accounts, claims, roles, moderation and feedback. Verify counts
  and a representative edit, upload and sign-in.
- Briefly freeze writes, capture both deltas, run the [final import](old-wiki-sync.md)
  against a copy and inspect the sync report. Review skipped v2 edits,
  renames, redirects and deletions. Recheck ordered conversion on changed
  articles, discussions, credits, profile reservations and media separately.
  Repeat the fetch until no unexplained differences remain.
- Keep one writable origin. For rollback freeze v2 first, capture its delta
  and reconcile it before reopening writes on MediaWiki. Retain the earlier
  system privately in read-only mode.

### 2. Incoming links and citations · high impact, reproduced

| Earlier URL | Deployed and local result | Required check |
|---|---|---|
| [/wiki/D/S_Afrika](https://dykkepedia.com/wiki/D/S_Afrika) | 404. Encoded D%2FS_Afrika works in v2 | Resolve literal paths against known titles without swallowing editor and history routes. |
| [/wiki/Dykkepedia_Team](https://dykkepedia.com/wiki/Dykkepedia_Team) | 404. The full project name works | Restore the shortcut to the existing Team page. |
| [/wiki/Spring?action=history](https://dykkepedia.com/wiki/Spring?action=history) | 200, ordinary article. Same issue for action=edit | Route to history or authorized editor. Preserve read access abroad. |
| [/wiki/Angeltveit?oldid=6355](https://dykkepedia.com/wiki/Angeltveit?oldid=6355) | 200, ordinary article despite a newer revision 6356 | Verify the actual revision against /wiki/Angeltveit/historikk?vis=w6355. Explain unavailable versions. Test diff links too. |
| [/mediawiki/index.php?title=Spring&oldid=1139](https://dykkepedia.com/mediawiki/index.php?title=Spring&oldid=1139) | 403 deployed, 404 local | Diagnose the hosting response before relying on application redirects. Retest on the final host. |
| [/wiki/Fil:Ds_spring1.JPG](https://dykkepedia.com/wiki/Fil:Ds_spring1.JPG) and [image](https://dykkepedia.com/mediawiki/images/4/41/Ds_spring1.JPG) | Both 404. The v2 /media/images/ path works | Preserve image embeds and link description pages to credits and licence information. |
| [/wiki/Dykkepedia.com:Personvern](https://dykkepedia.com/wiki/Dykkepedia.com:Personvern) | 404 | Route to current privacy information and verify contact details. |

Of 1,466 main titles, 81 contain slashes (77 aliases and four canonical
pages including D/S Olof). Another 21 miss the main resolver after following
redirects. These include retired lists, project shortcuts and dangling
redirects such as Algerøy pointing to Algrøyna, absent from the export.
Do not count these as 102 missing articles. Test the entire title list
over HTTP, including destination identity, encoding and redirect loops.
Twelve imported documents still contain dykkepedia.com/ references. Check
them on the replacement host. Spring's section links largely survived,
but cite_note-1 and cite_ref-1 lack matching rendered IDs.

All 2,097 archived image paths matched local media rows after Unicode NFC
normalization. **96 required normalization** for an exact match. The media
lookup uses exact paths. A simple prefix rewrite to
/media/images/7/72/Mul%C3%A5s01.jpg returned 404 on both builds. Generate
mappings to actual stored paths and verify all files, including duplicate
names, PDFs and thumbnails. This comparison did not verify production bytes.

### 3. Accounts, attribution and moderation · high impact, confirmed gap

[/konto](https://scuba-smoky.vercel.app/konto) and its status API returned
404 on the deployed site. This is intentional during testing. The owner
wants accounts before the switch. Earlier credentials do not carry over.
Only 25 of 226 imported contributor names matched an exported account name
exactly. A match cannot prove ownership.

Follow the [account release checks](accounts.md). Choose one canonical host,
redirect www before sign-in and test real devices, replacement devices,
verified recovery mail, admin access with a spare key and a disputed claim.
Keep review evidence private and retain a way to verify historical authorship
after MediaWiki closes. Registration requires a passkey. Optional email
helps only after enrollment. People without passkey support can edit anonymously
in Norway but cannot create an account or claim a profile. Decide whether
that exclusion is acceptable. Verify country restrictions, moderation and
feedback handling with production roles and the development bypass disabled.

### 4. Publication and discoverability · high impact, configuration pending

[Deployed robots.txt](https://scuba-smoky.vercel.app/robots.txt) disallows
all crawling. Keep staging excluded. Before opening indexing on the final
host check HTTPS, www redirects with paths and queries, mail records,
DYKKEPEDIA_ORIGIN, club links and canonical URLs. Review [publication risks](publication-review.md)
first. The dump strips camera metadata while the media endpoint sends stored
bytes. Check live originals separately. Test a fresh public export with
synthetic private account, claim, feedback and moderation records excluded.
No live database security audit or production restore was performed here.

## Content quality and accepted differences

- Compared revision IDs in revisions.jsonl with content/archive/history.json.
  All 1,436 non-redirect main revisions were indexed. The other 232 were
  redirects. An index entry alone cannot guarantee rendered fidelity or
  restore versions lost before the earlier reinstall.
- The coverage script measured 249,037 of 249,261 content words held across
  1,230 documents after excluding empty scaffolding and placeholders.
  Review the 14 pages below 90%, especially Short Sunderland captions and
  Norges Dykkeforbund addresses. Check visible warnings, locations, depth,
  access, references and attribution on representative long articles.
  Compare Spring, Plura and the retained Helleneset layout with saved edits.
  [Earlier checks](wiki-compatibility.md) cover the 17 recent front-page links.
- The namespace resolver matched 62/68 article discussions, 38/43 user
  titles and 4/38 project titles. Review exceptions privately for legitimate
  contributions. Never auto-publish excluded profiles. Forside, Spring,
  Dykkepedia.com:Om and Diskusjon:Afrika opened on both builds.
- The owner accepts replacement navigation and retired category and general
  meta pages. MediaWiki API clients are a separate compatibility risk.
  The recent-changes endpoint returned 403 deployed and 404 locally.
  Check logs for active consumers, feeds or embedded maps before retirement.
- After switching, monitor 403/404/5xx responses by legacy path family,
  incorrect revision targets, failed saves, recovery and uploads. Pause
  writes if data diverges or private data appears. Rehearse the rollback
  above before changing DNS.
