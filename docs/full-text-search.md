# Full-text search

## Goal

The owner asked (2026-12-05): "Possible to add full text search?" The header search matches page titles (`/api/sok`) and Geonorge's place names (`/api/steder`). This adds a search over the pages' text, edits made on the site included:

- `/sok?q=…` lists the pages that have every word of the query, with a snippet around the first match and the words marked.
- The header search's list ends with a row "Søk etter «…» i all tekst" that opens it.

The owner then asked that it tolerate typos: «kompresor» should find «kompressor».

Both searches also include the four public project pages as of 2026-12-17
on `develop`. Profiles and discussions stay out of both indexes. See
[the compatibility review](wiki-compatibility.md).

## Checks

- `bun run typecheck`, `bun run lint`, `bun run test`.
  - `tests/search.test.ts` covers folding (the same as the title search's, and of the same length, over every page in `content/docs.json`), a page's text, the query's words, and the snippet. Matching and ranking are tested against a real FTS5 index (`PageIndex`): title before headings before text, every word needed, accents, two-letter words as whole words, FTS5 syntax read as words, and a saved or removed page replacing the old one.
  - It also covers the typo correction: the edit distance (against the whole table, with and without a limit), the rules (lengths, short words, only words on no page, only when the query finds nothing), and that the pages' words follow an edit.
  - `tests/search-page.test.tsx` renders `/sok` and checks the line «Viser treff for «…»».
- With the dev server, a word added to an imported page in the editor, and a page created at `/ny`, are found at once, without a restart. A word removed in a later version is no longer found. The same holds for a typo of a new word.
- `/sok` at 1280 px and 390 px: hits, marks, the empty states, no sideways scrolling, `noindex`. With typos: `/sok?q=kompresor`, `flaskbank` and `vrka` show the line and mark «kompressor», «flaskebank» and «vrak»; `/sok?q=kompressor` is as before.
- The header list, by keyboard:
  - With nothing highlighted, Enter opens the first title or place hit, as before.
  - Arrowing down to the last row and pressing Enter opens `/sok`.
  - When neither search finds anything, Enter opens `/sok`.
  - Enter before the answers are in does nothing, as before.
  - The last row, highlighted before the answers arrive, stays highlighted when rows arrive above it.

## Decisions

- 2026-12-05: **No search engine or database index.** The whole text is about 1.5 M characters. A substring scan over a copy in memory is fast enough (below), sees edits right away, needs no new table or service, and adds no cost on the free plans.
- 2026-12-05: **One index per server instance.**
  - `lib/content/search-index.ts` indexes the imported pages once, like `lib/content/load.ts`.
  - Before each search it reads `max(id)` from `revisions`. Only when that is higher than the last id seen does it read the newest version of each page saved since (`savedPagesSince`) and replace those pages.
  - Versions are never changed or deleted, so a higher id is the only sign of a change.
  - If the database can't be read, the search goes on with what it has and logs the error.
- 2026-12-05: **The same pages as the title search.** It covers places, wrecks, clubs, shops and articles. Discussions and the old front page are left out.
- 2026-12-05: **What counts as text.**
  - The title.
  - The headings written in the text. The fixed section titles («Dykket», «Historie») are left out, since every page of a kind has them.
  - The body: the sections a page of its kind shows, the image caption, the facts' values, parking, notes, gas notes and visiting address for clubs and shops, and footnotes.
  - Link addresses and file names are left out.
- 2026-12-05: **Matching and ranking.**
  - Every word must match, anywhere in a word, so «vrak» finds «skipsvraket», which Norwegian compounds need.
  - Case and accents are folded the way `/api/sok` does it (`fold` in `lib/search.ts`). The folded text keeps the length of the text as written, so a match's position is the same in both and the snippet needs no offset table. Text is put in NFC first: 57 imported pages have decomposed letters.
  - Pages with more of the words in the title come first, then in the headings, then by how often the words appear in the body (at most 20 counted per word).
- 2026-12-05: **Limits.**
  - Words of one letter are dropped. At most 6 words (the longest) and 100 characters are used.
  - 50 hits are shown, with the total. Snippets are made only for the hits shown.
- 2026-12-05: **No API route.** `/sok` calls the search directly. It is rendered per request and not cached, like `/siste-endringer`.
- 2026-12-05: **Enter in the header list.**
  - With no row highlighted, Enter keeps its old meaning (the first title or place hit).
  - It opens `/sok` only once both searches have answered without a hit. Opening `/sok` earlier would take a fast typist to a list instead of the page they named.
  - The highlighted row is kept by key rather than by position. Otherwise the last row, highlighted while the answers are on the way, would turn into a page when they arrive.
  - On the map, where the text also filters the markers, this works the same way. A word with no title or place hit used to leave Enter doing nothing; now Enter leaves the map for `/sok`, which is the only place such a word can be found.
- 2026-12-05: **The last row is not prefetched** (`prefetch={false}`). Its address changes with every key, and every prefetch of `/sok` would run a search on the server. The page rows keep Next's default.
- 2026-12-06: **Typos: a word on few pages or none is also taken as the nearest word of the pages.**
  - The search runs as before. Only when it finds fewer than 3 pages are the query's words looked at one by one.
  - A word of letters only, of 4 letters or more, that is on fewer than 3 pages, is also looked for as the nearest word of the pages' own vocabulary: within 1 edit for words of 4 to 7 letters, 2 for longer ones. Shorter words are not corrected, nor offered as corrections: they already match a lot. Words with digits (years, depths) are not corrected.
  - The distance is Damerau–Levenshtein in its restricted form (optimal string alignment): an inserted, deleted or replaced letter, or two neighbours swapped, is one edit, so «vrka» is 1 from «vrak». A swapped pair is not edited again («ca» to «abc» is 3, not 2), which makes no difference to typos of 1 or 2 edits.
  - One correction per word: the nearest, then the one on most pages, then the first in the alphabet. «vrka» is 1 edit from «vrak» (169 pages), «vika» (12) and «vraka» (1), and becomes «vrak». Words that contain the word as typed are skipped: they find no page it doesn't.
- 2026-12-06: **A word already on 1 or 2 pages is likely spelt as meant.** It is corrected only when it has 8 letters or more, by 1 edit, and only to a word on more than 3 times as many pages.
  - Of 3,000 words drawn from the vocabulary, 1,930 are on fewer than 3 pages. With only the length rule, 383 of them were corrected, many wrongly: «smart» to «start», «sundt» to «rundt», «tarp» to «tare», «paller» to «aller».
  - With this rule 92 were. Most are typos in the pages themselves («decemeber», «instrcutor», «fyllling», «kompressoern») or other forms of the word («tilgjengeleg» to «tilgjengelig», «kommuner» to «kommune»). About ten are wrong («marstein» to «murstein», «beretning» to «besetning»); their pages come after the page with the word as typed.
- 2026-12-06: **Exact hits first, ranked as before.** Pages with every word as typed come first, in the order they had without corrections, then the pages found by a correction, ranked the same way. The snippet marks the word found, the correction included. A correction is named only when it found more pages; otherwise the empty state stays. Ten exact queries over the imported pages gave the same hits, order and snippets before and after.
- 2026-12-06: **The line on `/sok`.** Above the count: «Viser treff for «kompressor».», or «Viser også treff for «kompressor».» when some pages have the words as typed. The count then reads «44 treff» without the query, since the pages found don't have «kompresor». The query shown is the one typed, with each corrected word replaced (folded, so in lower case).
- 2026-12-06: **The vocabulary is built from the searched pages when a search first needs it** (`Vocabulary` in `lib/search.ts`), and dropped with them when an edit is laid over, so it can't differ from the index. A search that finds 3 pages or more never builds it.
  - It holds the words of 4 letters or more in the title, the headings and the text, each with the number of pages it is on, kept by length. Only the words within the edit limit in length are measured.
  - The distance is computed only within the limit of the diagonal, and stops at the first row past the limit.
  - Rebuilding after an edit, rather than updating, keeps it simple; a site edit is rare beside a search.

- 2026-12-06: **SQLite's FTS5 instead of our own matching, ranking and word list** (owner: reuse well-built tools over our own). `lib/page-index.ts` keeps an FTS5 index in memory per server instance, through `@libsql/client`, which the site already uses. This supersedes the decisions above on matching, ranking and the vocabulary; the page text, the query's words, the snippet and the overlay of edits stay as they were.
  - **Matching:** the trigram tokenizer finds a word anywhere in a word, as the scan did. Its accent removal folds as `fold` does («å» and «é» as «a» and «e», «æ» and «ø» kept; checked). A trigram needs 3 letters, so a two-letter word is matched as a whole word in a second table (unicode61): «ål» now finds 14 pages instead of 921 (it was found inside «alle»), «nå» 151 instead of 814.
  - **Ranking:** FTS5's BM25, with a word in the title weighing 10, in the headings 5 and in the text 1. The order differs from the old title-headings-count order (on 36 queries, 3–10 of the top 10 in common); the totals are the same.
  - **Typos:** only when the query finds nothing, each word that is on no page is replaced by the nearest word of FTS5's own list of the pages' words (`fts5vocab`), at most 1 edit away for 4–7 letters and 2 from 8 (`editDistance`, kept: the libraries in the tree count a swap as 2 edits, or are unmaintained), then the word on most pages. Candidates are all the words within that length, not FTS5's best trigram matches: by shared trigrams alone, «bergne» came out as «bergnebb» and «skovhiem» scored below the cut-off. So the «Viser også treff for» line and the rules for words on 1–2 pages are gone: a word on some page, even a typo there, is searched as typed.
  - **Checked against the old engine** on 36 queries over the imported pages: the same totals on 32; the other 4 are the two-letter words and «marstein» and «kompressoern», which exist as typed and are no longer also corrected. Every typo the old engine corrected is corrected the same way. Input with `"`, `*`, `AND`, `NOT` or `title:` is read as words, never as FTS5 syntax.
  - **Measured** (production build, Node, Mac): the index is filled in about 115 ms (112 under Bun, 117 under Node) when the first search comes, using about 36 MiB; two searches arriving together fill it once. A search takes 0.1–1.2 ms; one that needs a correction 10–24 ms, because it reads the words of about that length from `fts5vocab`. Code: see the commit.

## Measured cost (2026-12-05)

Measured in the Next server (Node, `next dev --webpack`) with `SEARCH_TIMING=1 NODE_OPTIONS=--expose-gc`. This logs the index's size and each search's wall and CPU time.

- **Index:** 1,233 pages, 2.93 M characters (title, headings, the body as written and folded). It added 3.7 MiB of heap and took 34 ms to build, once per instance.
  - Whether `--expose-gc` reached the server process was not confirmed.
  - The strings alone come to 3.45 MiB, counting one byte a character for Latin-1 strings and two for the 231 that are not, as V8 stores them. The two figures agree.
- **One search, warm** (the search function alone, the first call excluded, before the local test page below added a 45th «kompressor»):

  | Query | Hits | Time |
  | --- | --- | --- |
  | «kompressor» | 44 | 0.8 ms |
  | «flaskebank» | 9 | 0.6 ms |
  | «ubåt» | 46 | 0.5 ms |
  | «torsk» | 92 | 1.3 ms |
  | «en» | 1,111 | 1.5 ms |
  | «er» | 1,174 | 1.4 ms |
  | «dykk vrak torsk bunn meter» | 7 | 1.4 ms |

  The first search on a fresh instance took 1 to 3 ms.
- **Whole request:** the database poll is one small query per search. The whole `/sok` request took 45–75 ms in dev mode, mostly React rendering in development. Production rendering, and Next's prefetching in production, were not observed.
- **Monthly cost:** at 5,000 searches a month, the search itself is under 10 s of the 4 hours of Active CPU.

## Measured cost of typo correction (2026-12-06)

The engine before FTS5 (the same day); see the FTS5 decision above for the cost now. Measured the same way, in `next dev --webpack` with `SEARCH_TIMING=1 NODE_OPTIONS=--expose-gc`, over the imported pages.

- **Vocabulary:** 22,196 words of 4 letters or more, 185,000 characters, all Latin-1. It added 1.4 MiB of heap and took 55 ms to build (18 ms under Bun). It is built once per instance, on the first search that needs a correction, and again after an edit is laid over.
- **One search, warm** (three runs each, after the first):

  | Query | Shown as | Hits | Time |
  | --- | --- | --- | --- |
  | «kompresor» | «kompressor» | 44 | 2.5–2.6 ms |
  | «flaskbank» | «flaskebank» | 9 | 1.9–2.0 ms |
  | «vrka» | «vrak» | 492 | 1.6–1.7 ms |
  | «Kompresor flaskebank» | «kompressor flaskebank» | 8 | 2.3–2.8 ms |
  | «skovhiem» | «skovheim» | 284 | 2.8–3.0 ms |
  | six made-up words of 8 letters | (none) | 0 | 6.0–6.4 ms |

  The six made-up words are the worst case: each is counted in the whole text, then measured against about 13,000 words of its length. CPU time was the same as wall time once warm.
- **Exact queries** took what they took before: «kompressor» 0.7–0.8 ms, «flaskebank» 0.5 ms, «ubåt» 0.5 ms, «torsk» 1.3 ms, «en» 1.5 ms, «er» 1.4 ms, «dykk vrak torsk bunn meter» 1.3 ms.
- **The first typo search on an instance** took 102 ms, the vocabulary included. After a page was saved locally, the next typo search rebuilt it (76 ms) and took 130 ms. A search that finds 3 pages or more never pays for it.
- **Monthly cost:** even if all of 5,000 searches a month were typos, at 3 ms and a rebuild now and then, it is under a minute of the 4 hours.

## Discoveries

- Folding «å» to «a», as the title search does, made a short word like «ål» also find «al» in «alle» and «skal»: 921 of 1,233 pages. Since FTS5 a two-letter word is matched, and marked in the snippet, as a whole word: 14 pages. «ål» still finds the word «al», and longer words still match across «å» and «a».
- 2026-12-06: Corrections are made word for word. A typo in the first part of a longer word, «tarekrabbefestivl» for «tarekrabbefestivalen», is 3 edits from the word in the text and is not corrected, unless the shorter word stands on its own on some page. Typed right, the substring search finds it.
- 2026-12-06: The pages have typos of their own («kompressoern», «decemeber», «instrcutor»). A visitor who makes the same typo finds only those pages: since FTS5, a word that is on some page is not corrected.
- `tests/wiki-convert.test.ts` fails to load in a fresh install, and `bun run typecheck` reports two errors in `scripts/wiki/`: `katex` and `image-size` are imported there but not in `package.json`. This was so before this change.
