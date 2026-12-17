# Publication review

Roadmap item 23, 2026-12-05. What was checked before the repository is made
public, what was found, and what to do about each finding. This file is in
the repository, so it names places (files, page slugs, counts) and never the
personal data itself; maintainers get the exact strings for a history rewrite
separately.

## Scope and method

- Tree: this review's branch (LICENSE, NOTICE.md, README.md,
  CONTRIBUTING.md, SECURITY.md, `.env.example`, the tests in finding 2, and
  this file) with `feat/structured-editing` at 4613f35 merged in.
- History: every ref in the local clone (`develop`, `feat/dive-guide`,
  `feat/structured-editing`, the agents' working branches, and their
  `origin` and `sus` counterparts). At the last scan these held 176 commits,
  16 of them merges, and 912 distinct files' contents (63 MB uncompressed).
- gitleaks 8.30.1: `gitleaks git --redact --log-opts="--all" .` (160
  commits scanned, every non-merge commit) and `gitleaks dir --redact .`.
- Scripts over every tracked file and every file content in the history: IPv4
  and IPv6 addresses; e-mail addresses, also written as «[@]» or «(at)»;
  Norwegian phone numbers; and service identifiers (Turso database URLs and
  tokens, Vercel project and team ids, GitHub, AWS and API key shapes, JWTs).
- Read in full: all 34 user pages in `content/archive/people.json`, and the
  notes in `docs/` that deal with people and data (`roadmap-2026-12.md`,
  `old-wiki-sync.md`, `talk-and-profiles.md`, `picture-facts.md`).
- Scanned, with every match read: the contact fields and body text of every
  page in `content/docs.json`, `content/archive/old-versions.json` and
  `content/archive/talk.json` (addresses and numbers), the edit summaries in
  `content/archive/` (birth and residence details), the camera metadata in
  `data/dykkepedia-com/images.json`, every file in `docs/` (names, e-mail
  addresses, tokens, paths), and commit authors and messages.
- Not checked: the picture bytes in the database (not in git); anything kept
  on GitHub's side (releases, issues, pull request refs, forks); and the text
  of the 53 archived discussions for statements about people, beyond the scans
  above (they are on the live site, as on the earlier version).
- Commit ids below are those before the history rewrite of item 22.

## Owner's decisions, 2026-12-05

Findings 1 to 4 are decided:

1. `data/dykkepedia-com/` leaves the repository and its history. The six files
   are kept in the private archive (`studentenesundervannsklubb/dykkepedia-arkiv`,
   release `old-wiki-2026-12-05`, asset
   `dykkepedia-com-metadata-6083776-2026-12-05.tar.zst`, beside the zip). Done
   in the tree: the folder is removed and ignored, `data/.gitkeep` keeps
   `data/` in fresh clones, and `docs/old-wiki-sync.md` records the reversed
   decision.
2. The tests' archive data (fixed in the tree in 552ed5c) is replaced in the
   history.
3. Both e-mail addresses are replaced in the history of their files, by
   `fjernet@example.invalid`.
4. The rewritten history goes into the new, empty
   `studentenesundervannsklubb/dykkepedia` (roadmap item 22), so the
   repository to be made public never held the old commits; the scans are run
   again on exactly the rewritten branches.

The rewrite (one `git filter-repo` run over `develop`, `feat/dive-guide` and
`feat/structured-editing`, no tags) is recorded under "The history rewrite"
at the end of this file.

Findings 5 and 6 are decided too: both stay as they are (a). "The
contributors have released this info on their own": the profiles and the
webmaster's contacts were public on the earlier version, written there by
the people themselves. Neither blocks publication. The private archive
(`dykkepedia-arkiv`) stays private "for now".

## Summary

| # | Finding | Recommendation | Blocks publication |
| --- | --- | --- | --- |
| 1 | `data/dykkepedia-com/`: editors' IP addresses, the account list, photographers' contact details and photo positions in camera metadata | Decided (owner): removed from the tree; history rewrite | Yes |
| 2 | Tests used archive IP addresses and a photographer's phone number | Fixed in the tree here; history rewrite (decided) | Yes |
| 3 | The owner's personal e-mail address, and the earlier webmaster's written out in full, in old versions of two files | History rewrite (decided) | Yes |
| 4 | Old commits stay reachable on GitHub after a rewrite | Push to a fresh repository; re-run the scans (decided) | Yes |
| 5 | Contributor profiles with birth dates, ages, home towns and photos | Decided (owner): keep, as on the site | No (on the site already) |
| 6 | The earlier webmaster's private phone number and e-mail address on /om and Forside | Decided (owner): keep, as on the site | No (on the site already) |
| 7 | Contact details of clubs and shops in page text; a few name a person | Keep | No |
| 8 | Names in the repository's own documents | Keep (one fixed here) | No |
| 9 | Secrets | Keep: only the known false positives | No |
| 10 | Other IP addresses | Keep: server addresses in links | No |
| 11 | Original pictures are served with their camera metadata | Owner decision, later | No |
| 12–16 | Large files, `data/` and `.claude/`, commits, internal notes, a GPS fixture | Keep; commit authors handled in item 22 | No |

## Must be fixed before the repository is public

### 1. `data/dykkepedia-com/`: the earlier version's raw metadata

Where: the six tracked files in `data/dykkepedia-com/` (6.3 MB), and an
earlier copy of five of them in `data/dykkepedia-com-2026-12-05/`, which is in
the history only (added in f94d474, removed in fc98a7f).

What, in both copies:

- `revisions.json`: the IP addresses of 6 anonymous editors (7 edits), and one
  more in a revert summary.
- `users.json`: the 137 accounts the earlier version has now, with
  registration dates. 113 of them never made an edit: they are not
  contributors, and the site names none of them.
- `images.json`: the camera metadata of all 2,097 pictures: artist and camera
  owner names (235 and 28 fields), two photographers' work e-mail addresses
  (17 files), one photographer's phone number in the camera owner field (9
  files), GPS positions (24 files) and camera serial numbers (252 files).
- `uploadlog.json`, `pages.json`, `runs.jsonl`: uploader names (public
  contributors), page titles, and when the fetch ran.

Why it blocks: the site never shows IP addresses (`docs/old-wiki-sync.md`,
`docs/talk-and-profiles.md`), and item 22 moves the releases that hold
contributor names and IP addresses into a private repository; these files are
part of the same archive. The site never reads them. Only `scripts/wiki/`
does, and those scripts also need the private `revisions.jsonl` and the
archive database. `scripts/wiki/fetch.ts` writes all six files again on every
run, so they can be fetched again while the earlier version is online, and
the old-wiki zip in the archive holds them.

Recommendation: owner decision, then remove from the tree, and rewrite the
history. This reverses the owner's decision of 2026-12-05 in
`docs/old-wiki-sync.md` ("The small metadata files stay committed"), so it
needs the owner's yes. Then: check that the archive zip has the six files,
`git rm -r --cached data/dykkepedia-com`, ignore `data/dykkepedia-com/` in
`.gitignore`, update that decision, and drop both folders from every commit
in the rewrite (for example
`git filter-repo --invert-paths --path data/dykkepedia-com/ --path data/dykkepedia-com-2026-12-05/`).

Keep a `data/` folder in fresh clones when doing so (a tracked
`data/.gitkeep`, or `lib/db.ts` creating the folder): these files are the
only tracked thing in `data/`, and without the folder the local edits
database cannot be created (libsql answers "Unable to open connection to
local database data/edits.sqlite: 14"), so the site would no longer run from
a fresh clone without settings, as `README.md` says it does.

### 2. Archive data in the tests

Where: `tests/fixtures/artist.jpg` (added in 3ee1fdb), `tests/people.test.ts`,
`tests/edit-comment.test.ts`, `tests/wiki-namespaces.test.ts`.

What: the fixture copied a picture's metadata, including one photographer's
phone number in the camera owner field (three places in the file). The three
tests used IP addresses as examples: two editors' addresses from the archive,
a spammer's from a revert summary, and one that is not in the archive.

Done on this branch (552ed5c): the tests use documentation addresses
(192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24), and the phone number in the
fixture is zeros of the same length; the tests pass. The fixture keeps the
photographer's name (a public photo credit on the site, which the test reads)
and the camera's serial number.

Still in the history: rewrite it (`--replace-text` for the three test files;
the fixture is binary, so check that the rewrite reaches it, or replace that
one file's content with a blob callback).

### 3. Personal e-mail addresses in the history only

- The owner's personal e-mail address in earlier versions of
  `app/om/page.tsx` (taken off the page on 2026-12-03,
  `docs/authored-content.md`). It is the address being rewritten out of the
  commit authors in item 22; rewriting the authors alone leaves it readable in
  these versions of the file.
- The earlier webmaster's e-mail address, written out in full, in earlier
  versions of `components/footer.tsx`. /om shows it today, spelled out against
  address harvesters (finding 6).

Recommendation: rewrite both with `--replace-text` in the same rewrite (the
webmaster's unless the owner decides otherwise). The NDF office's address in
the same files belongs to an organisation: keep.

### 4. After the rewrite

- GitHub keeps commits reachable by their ids after a force-push (pull
  request refs, cached views), and forks keep their own copies. Item 22
  already pushes into a new repository instead of transferring the old one.
  For that to help, the history pushed there first must already have findings
  1–3 rewritten along with the authors; rewriting it a second time later would
  mean a force-push into the repository that is to go public. Check that the
  old repositories have no forks.
- Run gitleaks and these scans again on exactly the refs to be pushed. Other
  branches gained commits while this review ran.
- Every existing clone must be cloned anew, as after the rewrite of
  2026-12-05.

## Owner decisions: on the live site already

Both decided 2026-12-05: kept as they are (see "Owner's decisions" above).

### 5. Contributor profiles (`content/archive/people.json`)

226 profiles, one per contributor to the earlier version, each with their
edits and uploads. 34 also have the text of the person's old user page, shown
as the earlier version showed it (owner, 2026-12-05: "same info as before,
lose nothing"); the profiles are not indexed by search engines. 21 of the 34
user pages give one or more of:

- a full birth date (2): `Bruker:Arvid_Wam_Solvang`, `Bruker:Thaj`
- a birth year (9): `Bruker:Andreas`, `Bruker:Arnesten`, `Bruker:Bjørn_Arve`,
  `Bruker:DagSkjelvik`, `Bruker:GeirJ`, `Bruker:Joern_k`, `Bruker:Mczee`,
  `Bruker:MD`, `Bruker:Vthise`
- their age when written (7): `Bruker:Aschouw`, `Bruker:Bjornoj`,
  `Bruker:Goddis`, `Bruker:McLuddis`, `Bruker:Opheim`, `Bruker:Synnøve`,
  `Bruker:Wiggo`
- where they live or come from (14): `Bruker:Andreas`, `Bruker:Arnesten`,
  `Bruker:Arvid_Wam_Solvang`, `Bruker:Bjornoj`, `Bruker:Bjørn_Arve`,
  `Bruker:DagSkjelvik`, `Bruker:Danke`, `Bruker:Joern_k`, `Bruker:Magto`,
  `Bruker:McLuddis`, `Bruker:Mczee`, `Bruker:Opheim`, `Bruker:Pyro`,
  `Bruker:Wiggo`
- photos of themselves (4): `Bruker:Mczee`, `Bruker:MD` (one from
  childhood), `Bruker:Opheim`, `Bruker:Wiggo`

Also: 17 user pages give the person's full name (`Bruker:Arnesten`,
`Bruker:Aschouw`, `Bruker:Bjørn_Arve`, `Bruker:DagSkjelvik`, `Bruker:GeirJ`,
`Bruker:HenningS`, `Bruker:McLuddis`, `Bruker:Mczee`, `Bruker:MD`,
`Bruker:Opheim`, `Bruker:Pyro`, `Bruker:RiSk`, `Bruker:Synnøve`,
`Bruker:Thaj`, `Bruker:Tkalve`, `Bruker:Vthise`, `Bruker:Wiggo`; one more has
it as the user name); 3 link to the person's accounts elsewhere or own website
(`Bruker:Henrik`, `Bruker:Joern_k`, `Bruker:Opheim`); and `Bruker:Mczee`
credits two other people as photographers. The edit summaries in
`people.json` repeat the birth details for 7 of them
(`Bruker:Arvid_Wam_Solvang`, `Bruker:Bjornoj`, `Bruker:Bjørn_Arve`,
`Bruker:GeirJ`, `Bruker:Goddis`, `Bruker:Thaj`, `Bruker:Vthise`), as does
`data/dykkepedia-com/revisions.json` (finding 1).

The writers published this themselves on the earlier version, and the site
shows it. Git makes it much harder to take back: removing a page on request
would mean rewriting the history, and clones and forks keep their copies.

Options: (a) keep it, as on the site; (b) keep user-page text out of git:
store it in the database and keep only names, edits and uploads in
`people.json` (a code change, and a history rewrite of `people.json`);
(c) drop birth dates and places of residence from the archived text and edit
summaries (changes what the profiles show).

### 6. The earlier webmaster's private phone number and e-mail address

Where: /om, «Kontakt oss» (`app/om/page.tsx`; the owner's list, recorded in
`docs/authored-content.md`); the Forside page (`content/docs.json`); and older
versions of Forside (`content/archive/old-versions.json`), which also give the
founder's e-mail address. The addresses are spelled out against harvesters
(«… [@] …») but readable.

Recommendation: owner decision. Confirm that the webmaster agrees to be the
contact for this version, now in a public repository as well; otherwise point
«Kontakt oss» at the feedback form or a club address.

### 7. Contact details in page text

The contact fields of 96 club and shop pages in `content/docs.json` hold 150
phone numbers and e-mail addresses, and 7 pages in older versions hold 17.
They are the contacts of clubs, shops and dive centres: public information.
Some are a person's own mailbox or mobile used as the contact, and in a few
pages the text ties a number or address to a named person: `Flora` (a
signature with a phone number), `Nord-Troms_Dykkerklubb` (the board by name,
with the leader's number), `Spiro_Dykkeklubb` (a member's mobile and private
address as the club's contact), `Røssdalsvatnet` (a municipal officer's work
number and address in a quoted reply), `Cassis` (a dive centre owner's
mobile), `Midtdykk` (a shop's mobile), and older versions of
`Arendal_Undervannsklubb` (two leaders by name, with mobiles).

Recommendation: keep. They are the pages' content, written by their writers,
on the site now and on the earlier version before. Trimming personal numbers
from the text would be done on the site, by editing the pages.

### 8. Names in the repository's own documents

- `docs/roadmap-2026-12.md` names an organisation admin by GitHub user name:
  keep (it is public on GitHub), or write "an admin".
- `docs/talk-and-profiles.md`, `scripts/wiki/lib/people.ts` and
  `tests/people.test.ts` name four accounts that only ever posted spam: keep
  (the code needs them to hide those accounts).
- `docs/execplan.md` named the owner's home directory: fixed on this branch.

## Checked: nothing to do

### 9. Secrets

gitleaks over every ref found 4 matches, and over the tree 2. All are the
known false positive: the `generic-api-key` rule matching the `formkey` of a
Google Forms link in wiki text (`content/docs.json`, and the removed
`content/pages.json` in the history). No file content in the history holds a
Turso database URL or token, a Vercel project or team id, or a key of any
other shape; `.env.example` has placeholders only. No `.env` file, `.vercel/`
folder or database file is in this history. Optional: allow the formkey in a
`.gitleaks.toml` so a scan in CI passes.

### 10. Other IP addresses

Two server addresses in links in `content/docs.json` (a Kystverket map server
and an AADI data server), a private network address in an early
`next.config.ts`, and GPS positions that look like addresses.
`content/archive/` has none (`scripts/wiki/archive.ts` fails if any output
holds one). Keep.

### 11. Pictures keep their camera metadata on the site

Not about git, but found here: `/media/...` serves the earlier version's
originals as uploaded, with the camera metadata of finding 1 (names, work
e-mail addresses, a phone number, positions, serial numbers). Display copies
and new uploads are stripped (`lib/upload/`). Owner decision, later and
outside this review: strip personal fields from the originals served, or keep
them as uploaded. The public data dump (2026-12-05) has them stripped
(`lib/upload/strip-metadata.ts`). On 17 December the candidate started applying
the same filter to public media responses. The archive database keeps the
originals. Invalidate stale CDN responses when releasing and repeat the check
on the public host. Previously downloaded files cannot be recalled.

### 12. Large files

The largest file content in the history is 3.98 MB (the removed
`content/pages.json`); `content/docs.json` is 3.9 MB. No Git LFS pointers
remain; the archive database left the history on 2026-12-05. Keep.

### 13. `data/` and `.claude/`

`.claude/` was never tracked (`.gitignore` covers `.claude/worktrees/`).
`data/` holds only what finding 1 covers. Keep.

### 14. Commits

Authors: 162 commits carry the owner's personal e-mail address and the rest
GitHub's noreply address; this is handled by the rewrite in item 22. Messages:
no e-mail addresses besides the `Co-Authored-By` noreply lines, no IP
addresses, no phone numbers.

### 15. Internal notes in `docs/`

All 16 files were searched for tokens, private e-mail addresses, names and
paths, and the four that deal with people and data read in full; nothing
beyond finding 8. The notes speak of "the owner" and
record the owner's decisions; the Turso and Vercel project names and the live
address are fine to publish.

### 16. `tests/fixtures/iphone-o6-gps.jpg`

It carries the metadata, GPS position included, of a public picture of a
club house from the earlier version. Keep.

## Also needed around publication

- Turn on GitHub's private vulnerability reporting for
  `studentenesundervannsklubb/dykkepedia`: `SECURITY.md` relies on it.
- AGPL section 13: once other people's code is merged, the site should offer
  its users the source. A «Kildekode» link on /om (listed in
  `docs/authored-content.md`) would do, once the repository is public. Not
  done here, since it changes the site and needs a deploy.
- /om's table of data sources leaves out Geonorge's place names, which the
  search in the header uses (`app/api/steder/route.ts`): add it when /om next
  changes.
- `README.md` gives the live address, <https://scuba-smoky.vercel.app>;
  change it if the site moves.

## The history rewrite

Done 2026-12-05, by a cloud agent, with git-filter-repo in a fresh bare
repository holding only `develop`, `feat/dive-guide` and
`feat/structured-editing` (at 3447d8f), no tags. One run:

- `--mailmap`: the owner's personal address becomes the owner's GitHub
  noreply address, as author and committer; names unchanged.
- `--invert-paths`: `data/dykkepedia-com/` and `data/dykkepedia-com-2026-12-05/`
  are dropped from every commit.
- `--file-info-callback`, limited by path: the four IP addresses and the
  phone number that 552ed5c replaced in the tests become the same
  documentation addresses and zeros in every earlier version of
  `tests/people.test.ts`, `tests/edit-comment.test.ts`,
  `tests/wiki-namespaces.test.ts` and `tests/fixtures/artist.jpg` (same
  length in the JPEG); the earlier webmaster's full address in old
  `components/footer.tsx` and the owner's personal address in old
  `app/om/page.tsx` become `fjernet@example.invalid`.

| Branch | Before | After | Commits |
| --- | --- | --- | --- |
| `develop` | 764992c | 671d231 | 32, 32 (same tree) |
| `feat/dive-guide` | ef86765 | efd7e1f | 23, 23 (only `app/om/page.tsx` differs: the replaced address) |
| `feat/structured-editing` | 3447d8f | b911fb6 | 186, 185 (same tree) |

One commit became empty and was pruned: f94d474 "chore: snapshot of the old
wiki's edit history and file details" (it only added
`data/dykkepedia-com-2026-12-05/`). Commit messages that name older commit
ids keep the old ids.

Checks on the rewritten repository: every author and committer address is
GitHub's noreply address; `git log --all -p` holds neither replaced e-mail
address, none of the replaced IP addresses or the phone number, and no path
under `data/dykkepedia-com`; gitleaks (8.21.2, `gitleaks git --redact
--log-opts=--all`, 166 commits) finds the 4 known Google Forms formkeys only.
The lead session repeated the author, address, path and gitleaks checks on
the three pushed branches (167 commits with 7154819, the same 4 formkeys).
The other scans over every file version outside `content/`: IPv4, 9 distinct,
all documentation ranges, the `1.2.3.4` example in `scripts/wiki/lib/`, and
the private network address in an early `next.config.ts`; e-mail shapes, 14
distinct, all organisations, examples or `fjernet@example.invalid`, apart from
the address /om shows spelled out with «[@]» (finding 6, kept);
Norwegian phone numbers, 5 in `app/om/page.tsx` and `components/footer.tsx`
(the NDF office and the contacts of finding 6) and one false match in
`public/dybdekurver.svg`.

The cloud session had no access to `studentenesundervannsklubb/dykkepedia`,
so it left the rewritten branches on `kluvin/scuba` as `rewrite/*`. The lead
session pushed them from there on 2026-12-05 (develop 671d231,
feat/dive-guide efd7e1f, feat/structured-editing 7154819; default branch
`develop`), deleted the org's old `scuba`, and pointed the local checkout at
the new repository. The old history is kept, private: `kluvin/scuba`
(untouched, until the owner says it may go), and a bundle of its three
branches in `data/backups/` and on the release
`history-before-noreply-2026-12-05` of `dykkepedia-arkiv`.
