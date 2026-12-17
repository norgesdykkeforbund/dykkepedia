# Discussions, contributors and project pages

Roadmap item 4 (`docs/roadmap-2026-12.md`): what the earlier version of Dykkepedia had besides its main pages.

## Goal

- Discussion pages (`/wiki/Diskusjon:<page>`) shown with their page and editable wiki-style, through the same document model, save check, `revisions` table, editor and history as any page. Never mixed into search, Oversikt or the map.
- A read-only profile for every contributor (`/wiki/Bruker:<Name>`, noindex): their user page as the earlier version showed it, their edits and their uploads.
- Four project pages (`/wiki/Dykkepedia:Om`, `Dykkepedia_Team`, `Nyhetsbrev_1`, `Tillatelser`), linked from `/om`. Since 2026-12-17 these and the current introduction are editable by admins. See [wiki compatibility](wiki-compatibility.md).
- One converter entry point for every namespace (`scripts/wiki/lib/convert.ts`, `convertWikitext(wikitext, namespace, title)`), and one link resolver shared by the converter and the save check (`lib/content/namespaces.ts`).

`bun scripts/wiki/archive.ts` reads `data/dykkepedia-com/` and writes `content/archive/talk.json`, `people.json` and `project.json`; `--dry-run` prints the report without writing.

## Checks

- `bun run content:check` runs the 53 archived discussions through both editor gates, and asserts that every page link in `content/docs.json` and `content/archive/` resolves to itself (1,818 links in 1,325 documents, 2026-12-05).
- `archive.ts` accounts for all 68 discussions and fails if any output holds an IP address or a spam account's name, or a link that leads elsewhere than the site would send it.
- `tests/wiki-namespaces.test.ts`: old spellings, user-name comparison, slashes in addresses, where each namespace's links lead.
- Saved locally (2026-12-05, dev server, local `data/edits.sqlite`): an archived discussion (Katja), an empty one (first save creates it: Møllesteinvraket), one with a slash (Ofotfjorden/Narvik_havn, then restored to its archived text through the history API), and the discussion of a page created on the site. `/api/sok` and `/oversikt` list the same pages before and after; the main page's text is unchanged; the stored revisions have no summary; the page's «Diskusjon» link turns to "exists". Not yet seen against a production build, where the main pages are prerendered and the link depends on `revalidatePath`.
- `/wiki/Bruker:<spam account>`, `/wiki/Bruker:<IP>`, `/wiki/Diskusjon:<no such page>`, `/wiki/Diskusjon:Forside`, and `/rediger`, `/historikk` and save requests on `Bruker:` and `Dykkepedia:` pages answer 404.

## Decisions

- 2026-12-05. A discussion's slug is `Diskusjon:<slug of its page>`, so a renamed page keeps its discussion (Junkeren i Hommelvika → Junker 52 (Hommelvika), Svenner Dykkeklubb → Larvik Dykkeklubb, Z2 Georg Thiele → Georg Thiele); the old addresses redirect. A discussion whose page this site does not have (9) is shown at its own address, without a way back.
- 2026-12-05. Every existing page has a discussion address; it is empty until the first save. The front page has none (it redirects to /oversikt). `/ny` cannot create `Diskusjon:` pages (a title cannot hold ":").
- 2026-12-05. Talk saves store `entry_json` and `article_json` as null, and the summary queries skip `Diskusjon:` slugs, so nothing about a discussion reaches the lists, search or map. A save refreshes the discussion and its page, not the lists.
- 2026-12-05 (owner). Profiles show the old user page text, as dykkepedia.com showed it: "lose nothing". The spam accounts (Amalie95, OwenLatimer, YeriAIStudio, Velidhoo) are never shown; technical subpages (.js/.css) and empty user pages stay in `people.json` under `hidden`. Under this decision the bot's page (Bot andreas) is shown too. Switch: `SHOW_USER_PAGE_TEXT` in `lib/content/archive.ts`.
- 2026-12-05 (owner). This site is Dykkepedia's next version: the earlier wiki is «forrige versjon av Dykkepedia», never an outside source. `/om` gets a Historie section, and its licence paragraph says the content was under CC BY-NC-SA 3.0 in earlier versions and still is.
- 2026-12-05. Om's sentence "I skrivende stund er det lastet opp {{NUMBEROFARTICLES}} artikler og {{NUMBEROFFILES}} filer." is left out: the counters showed live numbers that no longer exist. `archive.ts` fails if the sentence changes.
- 2026-12-05. User names are compared the way MediaWiki does (first letter in any case, the rest exact: `userKey`), page titles in any case (`nameKey`).
- 2026-12-05. IP addresses: edits by one show as "anonym"; links to an IP's contributions or user page become the word "anonym"; no profile is made from one.

## Discoveries

- revisions.json lists a page in several groups when its history was fetched in parts; merged by page id, 2,096 of 2,097 files have a known uploader (one, `Fil:1989. MS Fjordbuen, …`, has none). Unmerged, only 23 uploaders were found.
- The earlier version kept only one revision per page from before its 2023 upgrade (3,787 pages, none with two), so a profile lists only the last pre-2023 edit of each page, and a pre-2023 file's "uploader" is whoever edited its description page last before 2023. The upload log starts in 2023.
- Revision ids follow time within a page but not across pages (pages were imported later), so profile lists sort by date.
- Contributors: 237 names in the history; less 6 IP addresses, 4 spam accounts and 2 system accounts, 225 people. Aschouw has a user page but no edit kept, so 226 profiles. The roadmap's 227 counted two spam accounts; there are four. WiggoE and Wiggoe are two accounts.
- User pages: 43 in the archive. 34 shown, 9 not: Bjornoj/extraeditbuttons.js and Bjornoj/XEB/live.css (technical), Hilmarstjern, Jast, Peter Pan, Smejan (empty), Amalie95, OwenLatimer, YeriAIStudio (spam). Synnøve's page was last edited from an IP address: "Sist endret … av anonym".
- Discussions: 41 with their page, 3 with a renamed page, 9 without a page here, 7 redirects, 4 redirects into namespaces not shown (Dykkepedia Team, Dykkewiki todolist, Sandbox, Hovedside → Forside), 4 empty (DS Uranus, Forside, Signaler, Sigrun).
- The converter reproduces `content/docs.json` from the newest old-wiki revisions for 1,228 of 1,234 main pages, from the archive database and from `content/` alike; the six others are the lake sites hand-fixed in e158cdd.
- Words not carried over (printed by `archive.ts`): table and image options (thumb, border, class), template and category names, the IP digits in two discussions (DIR, Spring), and map queries on Edvinf's and Joakimsk's user pages.
