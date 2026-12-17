# dykkepedia.com release checks · 2026-12-17

Keep DNS unchanged while testing [v2](https://scuba-smoky.vercel.app/oversikt).
The owner chose the December archive as the baseline and approved a release
to that Vercel site only. Later changes on MediaWiki are outside the import.
Account registration stays invite-only in development. Public editing remains
available from Norway.

## Incoming links

The first comparison found working MediaWiki pages that returned 404, 403
or the latest article in place of a historical version on the earlier v2
release. The staging release resolves those URLs from published data.
Its runtime has no dependency on the [earlier host](https://dykkepedia.com/wiki/Forside).

| Local production replay | Cases | What was checked |
| --- | ---: | --- |
| Public titles | 3,755 | Final paths, literal slashes, escaped characters, file references and explicit retirements |
| Numeric page IDs | 3,755 | Same destinations through the script entry point |
| Main redirect revisions without a namespace | 226 | A permanent link to the redirect follows its recorded target |
| Historical versions | 1,504 | 1,470 rendered versions and 34 explicit notices for unavailable content |
| Original media | 2,097 | Expected stored path, picture type and a second pass through the metadata filter |
| Thumbnail addresses | 2,097 | Expected image destination and availability of separate display copies |

Run `bun scripts/wiki/link-index.ts` against the private export to verify the
public index. Use `--write` only to regenerate reviewed public identifiers,
aliases and the eight published file descriptions without media. With a
local production build, an isolated edits database and local media, run
`bun scripts/wiki/check-links.ts PORT`. This intentionally targets loopback.
The 13,434 checks passed. Counts describe cases, including the intentional
outcomes below. Traffic volume and old links missing from the export are
unknown.

- The 1,466 main titles include 81 with literal slashes. Four retired
  maintenance shortcuts return 410. Query lists and categories go to v2
  filters. The Algerøy redirect named a missing page, so it opens a search.
- The 34 versions with no displayable article comprise 19 retired query-list
  versions and 15 empty or redirected discussions. The resolver never uses
  an unrelated revision number to silently substitute today's article.
  History lost in the earlier reinstall cannot be reconstructed from this
  export. Reused numbers with no title remain inherently ambiguous.
- The 2,108 file pages include 2,097 originals, three aliases and eight
  descriptions where MediaWiki already lacked the file. Of the stored
  paths, 96 required Unicode normalization. Three pairs differ only by
  case. A thumbnail uses the existing display copy or original, so its
  intrinsic pixel dimensions can differ. The missing SanctSvithun PDF
  leads to its surviving description.
- All 14 absolute links back to Dykkepedia in 12 documents reached their
  destinations in a local build. Verified Spring's 27 heading, widget and
  citation IDs, including escaped spellings. Tested a version link with
  a fragment, both kinds of history feed and literal slashes. See the
  [article checks](wiki-compatibility.md).
- The index excludes unpublished accounts, private material and unrelated
  MediaWiki administration pages. Search, contributions, recent changes,
  category filters, file paths, permalinks and diffs cover common special
  links. API compatibility and every MediaWiki extension are out of scope.
  Check existing access logs for important client traffic before retirement.

## Hosting and publication

On 17 December the explicit script redirects in `c54b85c` fixed the
staging 403 (`x-vercel-mitigated: deny`). The
[Spring revision link](https://scuba-smoky.vercel.app/mediawiki/index.php?title=Spring&oldid=1139)
now reaches the imported version. All five script entry points, including
PATH_INFO, passed the [staging checks](wiki-compatibility.md#live-release-checks).
Repeat on the intended host. Even identical application code can see different
edge filtering and redirect behaviour on a new domain or reverse proxy.

Before opening indexing, verify certificates for the apex and www, mail
and verification records, and a path-preserving www redirect. Configure
`DYKKEPEDIA_ORIGIN=https://dykkepedia.com` for canonical and club links.
Only enable `DYKKEPEDIA_INDEXING=true` on the approved production build.
In a local rehearsal the apex served 1,236 distinct sitemap entries.
The staging hostname disallowed crawling and returned an empty sitemap.
Review privacy, feedback ownership and [media publication](publication-review.md).
A cached earlier download may still contain metadata.

## Accounts and data recovery

Accounts are independent of switching domains. [Account checks](accounts.md)
cover invitations, mandatory passkeys, optional member recovery and
independently reviewed claims. Real mail, production admin access and
spare passkeys need testing before enabling accounts. Keep the current
moderation credential until then. Check the [private backup procedures](maintenance.md)
and restrict access to claim evidence and recovery data.

On 17 December a local browser rehearsal used virtual passkeys and synthetic
data. An online SQLite backup restored into a fresh database with all rows
and image bytes identical across 11 durable tables. The two transient
tables started empty. Integrity and foreign key checks passed. An existing
session, an unused invitation and a revoked key failed. Fresh member and
admin sign-in, the revoked profile link, moderation access, history credits,
a new edit and visibility of moderated comments and pictures all passed.

Before switching, verify an isolated restore of the production visitor
tables, revision ownership, moderation state and uploaded pictures.
Reconcile credentials and roles against the latest revocations. Invalidate
old sessions and outstanding codes before accepting sign-ins. Keep the
earlier system recoverable and read-only. Use one writable origin. For a
rollback, first pause v2 writes, preserve new v2 data and record outstanding
edits, uploads and account changes. Restoring DNS alone will strand them.
Monitor 403, 404 and 5xx responses by historical path, failed saves, uploads
and moderation access. Log paths and aggregate counts without private tokens,
query contents or request bodies.
