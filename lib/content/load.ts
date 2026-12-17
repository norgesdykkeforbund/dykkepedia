/**
 * Server-side access to the site's content in /content.
 *
 * `content/docs.json` holds every page imported from the old wiki as a page
 * document (`lib/doc/page-doc.ts`); the pages, map entries and article lists
 * are built from it once per server process. `content/enrichment.json`
 * (county and drive time, `bun run content:enrich`), `content/media.json`
 * and `content/redirects.json` complete it. Edits made on the site live in
 * the database and are laid over this in `lib/content/live.ts`.
 */
import fs from "node:fs";
import path from "node:path";
import { getArchivedTalk, getProjectPage } from "@/lib/content/archive";
import type { ArticleSummary, Enrichment, EntryDetail, EntrySummary } from "@/lib/content/types";
import { type PageDoc, buildFromDoc } from "@/lib/doc/page-doc";
import { isProjectSlug, isTalkSlug } from "@/lib/wiki-namespaces";

const CONTENT_DIR = path.join(process.cwd(), "content");

function readJson<T>(file: string, fallback: T): T {
  const full = path.join(CONTENT_DIR, file);
  if (!fs.existsSync(full)) return fallback;
  return JSON.parse(fs.readFileSync(full, "utf8")) as T;
}

export type ImportedPage = { updatedAt: string | null; doc: PageDoc };

type Store = {
  enrichment: Record<string, Enrichment>;
  docs: Record<string, ImportedPage>;
  entries: EntrySummary[];
  entryBySlug: Map<string, EntrySummary>;
  articles: ArticleSummary[];
  pages: Record<string, EntryDetail>;
  redirects: Record<string, string>;
  /** Lower-cased, space-normalised title or slug → canonical slug. */
  lookup: Map<string, string>;
};

let store: Store | null = null;

function load(): Store {
  if (store) return store;
  const enrichment = readJson<Record<string, Enrichment>>("enrichment.json", {});
  const docs = readJson<Record<string, ImportedPage>>("docs.json", {});
  const pages: Record<string, EntryDetail> = {};
  const entries: EntrySummary[] = [];
  const articles: ArticleSummary[] = [];
  for (const [slug, { updatedAt, doc }] of Object.entries(docs)) {
    const built = buildFromDoc(slug, doc, updatedAt);
    pages[slug] = built.detail;
    if (built.entry) entries.push(withEnrichment(built.entry, enrichment));
    if (built.article) articles.push(built.article);
  }
  const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, "nb");
  entries.sort(byTitle);
  articles.sort(byTitle);
  const redirects = readJson<Record<string, string>>("redirects.json", {});
  const lookup = new Map<string, string>();
  for (const [slug, page] of Object.entries(pages)) {
    lookup.set(lookupKey(slug), slug);
    lookup.set(lookupKey(page.title), slug);
  }
  for (const [from, to] of Object.entries(redirects)) if (!lookup.has(lookupKey(from))) lookup.set(lookupKey(from), to);

  store = { enrichment, docs, entries, entryBySlug: new Map(entries.map((entry) => [entry.slug, entry])), articles, pages, redirects, lookup };
  return store;
}

/** The imported version of a page as a document: its first version. A discussion's is in content/archive/talk.json. */
export function getImportedDoc(slug: string): ImportedPage | null {
  if (isProjectSlug(slug)) return getProjectPage(slug);
  if (isTalkSlug(slug)) return getArchivedTalk(slug);
  const { docs } = load();
  return Object.hasOwn(docs, slug) ? docs[slug] : null;
}

function withEnrichment(entry: EntrySummary, enrichment: Record<string, Enrichment>): EntrySummary {
  const extra = enrichment[entry.slug];
  // Enrichment computed for other coordinates is stale; ignore it.
  if (!extra || extra.lat !== entry.lat || extra.lon !== entry.lon) return entry;
  return { ...entry, region: extra.region, travel: extra.travel };
}

/**
 * Add county and drive time to an entry built after the content build (an
 * edit). An entry at a position the build has not covered keeps its own,
 * looked up when it was saved (`lib/place-facts.ts`).
 */
export function enrichEntry(entry: EntrySummary): EntrySummary {
  return withEnrichment(entry, load().enrichment);
}

/** Whether content/enrichment.json has this entry at its present position. */
export function enrichmentCovers(entry: Pick<EntrySummary, "slug" | "lat" | "lon">): boolean {
  const extra = load().enrichment[entry.slug];
  return Boolean(extra) && extra.lat === entry.lat && extra.lon === entry.lon;
}

/** Slug for a page title or link target, following redirects; null for missing pages. */
export function findSlug(title: string): string | null {
  return load().lookup.get(lookupKey(title)) ?? null;
}

let mediaIndex: Map<string, [string, number, number] | [string]> | null = null;

/** Normalised file name → stored path and pixel size, from content/media.json. */
export function getMediaIndex() {
  mediaIndex ??= new Map(Object.entries(readJson<Record<string, [string, number, number] | [string]>>("media.json", {})));
  return mediaIndex;
}

let archivePictures: Map<string, { file: string; width: number; height: number }> | null = null;

/**
 * A picture in the archive by its stored path ("images/a/a2/Kongstind.jpg"):
 * its file name as pages name it and its pixel size; null when the archive
 * has no such picture, or no size for it. What the save check takes for a
 * picture put into a page (lib/doc/validate.ts).
 */
export function getArchivePicture(path: string): { file: string; width: number; height: number } | null {
  archivePictures ??= new Map(
    [...getMediaIndex().values()].flatMap(([stored, width, height]) =>
      width && height ? [[stored, { file: stored.slice(stored.lastIndexOf("/") + 1).replaceAll("_", " "), width, height }] as const] : []
    )
  );
  return archivePictures.get(path) ?? null;
}

export function lookupKey(value: string) {
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // keep as is
  }
  return decoded.normalize().replaceAll("_", " ").replace(/\s+/g, " ").trim().toLocaleLowerCase("nb-NO");
}

export function getEntries(): EntrySummary[] {
  return load().entries;
}

export function getEntry(slug: string): EntrySummary | null {
  return load().entryBySlug.get(slug) ?? null;
}

export function getArticles(): ArticleSummary[] {
  return load().articles;
}

export function getPage(slug: string): EntryDetail | null {
  const { pages } = load();
  return Object.hasOwn(pages, slug) ? pages[slug] : null;
}

export function getPageSlugs(): string[] {
  return Object.keys(load().pages);
}

/**
 * Resolve a requested slug to a page. Returns `{ page }` for an exact match,
 * `{ redirect }` when the request should go to another slug (old titles,
 * different case or spaces), or null when nothing matches.
 */
export function resolveSlug(requested: string): { page: EntryDetail } | { redirect: string } | null {
  const { pages, redirects, lookup } = load();
  let slug = requested;
  try {
    slug = decodeURIComponent(requested);
  } catch {
    // keep as is
  }
  if (Object.hasOwn(pages, slug)) return { page: pages[slug] };
  if (Object.hasOwn(redirects, slug)) return { redirect: redirects[slug] };
  const match = lookup.get(lookupKey(slug));
  return match ? { redirect: match } : null;
}

/** Map of existing slugs, for rendering links in client components. */
export function pageTitle(slug: string): string | null {
  if (isProjectSlug(slug)) return getProjectPage(slug)?.doc.title ?? null;
  return getPage(slug)?.title ?? null;
}
