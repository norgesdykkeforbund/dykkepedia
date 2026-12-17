/**
 * The full-text search over the pages as visitors see them
 * (docs/full-text-search.md). Server only.
 *
 * The imported pages go into an FTS5 index in memory (`lib/page-index.ts`)
 * once per server instance, like the store in `lib/content/load.ts`.
 * Versions saved on the site replace them there: each search asks for the
 * newest version's id, and only when it is higher than the last one seen
 * reads the pages saved since. Versions are never changed or deleted, so
 * nothing else can make the index stale. Like the title search, it holds the
 * places, clubs, shops, articles and public project pages. Profiles,
 * discussions and the earlier front page are left out.
 */
import { projectArticles, projectTitle } from "@/lib/content/archive";
import { isEnglishClubPage } from "@/lib/club-sites";
import { enrichEntry, getArticles, getEntry, getImportedDoc, getPageSlugs } from "@/lib/content/load";
import type { EntrySummary } from "@/lib/content/types";
import type { PageDoc } from "@/lib/doc/page-doc";
import { PageIndex } from "@/lib/page-index";
import { latestRevisionId, savedPagesSince } from "@/lib/revisions";
import { type IndexedPage, MAX_HITS, type SearchResult, pageText, queryWords } from "@/lib/search";

/** `SEARCH_TIMING=1` logs how long the index took to build and each search took (docs/full-text-search.md). */
const TIMING = Boolean(process.env.SEARCH_TIMING);

let index: PageIndex | null = null;
/** The newest version laid over. */
let seen = 0;
let refreshing: Promise<void> | null = null;

/** Kind and place as `/oversikt` shows them. A club's pages in English are left out (lib/club-sites.ts). */
function indexed(slug: string, doc: PageDoc, entry: EntrySummary | null, article: boolean): IndexedPage | null {
  if (isEnglishClubPage(slug)) return null;
  if (entry) return { slug, title: entry.title, kind: entry.kind, place: entry.region.municipality ?? entry.region.county, text: pageText(doc) };
  if (article) return { slug, title: projectTitle(slug, doc), kind: "article", place: null, text: pageText(doc) };
  return null;
}

/** The index of the imported pages, made by the first search; two searches at once share it. */
function pageIndex(): PageIndex {
  if (index) return index;
  const started = performance.now();
  const articles = new Set(getArticles().map((article) => article.slug));
  const pages: IndexedPage[] = projectArticles().map(({ slug, title, doc }) => ({
    slug, title, kind: "article", place: null, text: pageText(doc),
  }));
  for (const slug of getPageSlugs()) {
    const doc = getImportedDoc(slug)?.doc;
    const page = doc ? indexed(slug, doc, getEntry(slug), articles.has(slug)) : null;
    if (page) pages.push(page);
  }
  index = new PageIndex(pages);
  if (TIMING) console.info(`[sok] index: ${pages.length} pages read in ${(performance.now() - started).toFixed(0)} ms, FTS5 filling`);
  return index;
}

async function refresh(of: PageIndex) {
  const latest = await latestRevisionId();
  if (latest <= seen) return;
  const saved = await savedPagesSince(seen);
  await of.update(saved.map((row): [string, IndexedPage | null] => [row.slug, indexed(row.slug, row.doc, row.entry ? enrichEntry(row.entry) : null, row.article !== null)]));
  seen = Math.max(latest, ...saved.map((row) => row.id));
}

/** The live pages that have every word of the query, best first (`lib/page-index.ts`). */
export async function searchPages(query: string): Promise<SearchResult> {
  // An empty /sok, or a query of single letters, needs neither the database nor the index.
  if (queryWords(query).length === 0) return { words: [], total: 0, hits: [] };
  const of = pageIndex();
  try {
    await (refreshing ??= refresh(of).finally(() => (refreshing = null)));
  } catch (error) {
    // The imported pages, and the edits read before, can still be searched.
    console.error("Full-text search: could not read the saved versions", error);
  }
  if (!TIMING) return of.search(query, MAX_HITS);
  const started = performance.now();
  const result = await of.search(query, MAX_HITS);
  const corrected = result.corrected ? ` as «${result.corrected.query}»` : "";
  console.info(`[sok] «${query}»: ${result.total} hits${corrected}, ${(performance.now() - started).toFixed(2)} ms, rss ${(process.memoryUsage().rss / 2 ** 20).toFixed(0)} MiB`);
  return result;
}
