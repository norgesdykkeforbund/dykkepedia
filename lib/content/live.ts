/**
 * Content as visitors see it: the imported pages with the newest saved
 * version of each page laid over them, plus pages created on the site.
 * Server only (reads the edits database).
 *
 * A page's discussion (`Diskusjon:<slug>`, docs/talk-and-profiles.md) is a
 * page of its own here: it starts from the old wiki's discussion when there
 * was one, else empty, and is saved like any page. It is not on the map, in
 * the place and article lists or in the search; /oversikt lists discussions
 * in a tab of their own (owner, 2026-12-05: «i should be able to find
 * diskusjonssider in oversikt»).
 */
import { cache } from "react";
import { archiveIndex, archivedDocs, getArchivedTalk } from "@/lib/content/archive";
import { enrichEntry, getArticles, getEntries, getEntry, getImportedDoc, getMediaIndex, resolveSlug } from "@/lib/content/load";
import { NO_TALK, resolveInNamespace } from "@/lib/content/namespaces";
import type { ArticleSummary, DiscussionSummary, EntryDetail, EntrySummary } from "@/lib/content/types";
import { type PageDoc, buildFromDoc, newDoc } from "@/lib/doc/page-doc";
import { withoutHiddenMainPictures, withoutHiddenPictures } from "@/lib/page-pictures";
import { createdSlug, editedSummaries, latestRevision, savedDiscussions } from "@/lib/revisions";
import { isProjectSlug, mainOfTalk, nameKey, splitNamespace, talkSlug } from "@/lib/wiki-namespaces";

export type LivePage = {
  page: EntryDetail;
  entry: EntrySummary | null;
  /** The current version as a document, for the editor. */
  doc: PageDoc;
  /** The newest saved version, or null when the page is as imported. */
  revisionId: number | null;
  /** False for pages created on the site: they have no imported first version. */
  imported: boolean;
  /** Set for a discussion. */
  talk?: TalkOf;
};

export type TalkOf = {
  /** The page discussed; null for an old discussion of a page this site does not have. */
  main: { slug: string; title: string; place: boolean } | null;
};

function decode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * A page by requested slug, edits included; `redirect` for other spellings;
 * null when missing. Pictures uploaded into it and hidden in /moderering
 * are left out, for visitors and for the editor alike.
 */
export const getLivePage = cache(async (requested: string): Promise<LivePage | { redirect: string } | null> => {
  const found = await findLivePage(requested);
  return found && "page" in found ? withoutHiddenPictures(found) : found;
});

async function findLivePage(requested: string): Promise<LivePage | { redirect: string } | null> {
  const namespaced = splitNamespace(requested);
  if (namespaced?.ns === "project") {
    const slug = resolveInNamespace(requested);
    if (!slug) return null;
    if (slug !== decode(requested)) return { redirect: slug };
    const base = getImportedDoc(slug);
    if (!base) return null;
    const revision = await latestRevision(slug);
    const page = revision?.detail ?? buildFromDoc(slug, base.doc, base.updatedAt).detail;
    return { page, entry: null, doc: revision?.doc ?? base.doc, revisionId: revision?.id ?? null, imported: true };
  }
  if (namespaced) return namespaced.ns === "talk" ? getLiveTalk(requested, namespaced.rest) : null;
  const resolved = resolveSlug(requested);
  if (resolved && "redirect" in resolved) return resolved;
  if (resolved) {
    const slug = resolved.page.slug;
    const revision = await latestRevision(slug);
    if (!revision) return { page: resolved.page, entry: getEntry(slug), doc: getImportedDoc(slug)!.doc, revisionId: null, imported: true };
    return { page: revision.detail, entry: revision.entry ? enrichEntry(revision.entry) : null, doc: revision.doc, revisionId: revision.id, imported: true };
  }
  const slug = await createdSlug(requested);
  if (!slug) return null;
  if (slug !== decode(requested)) return { redirect: slug };
  const revision = (await latestRevision(slug))!;
  return { page: revision.detail, entry: revision.entry ? enrichEntry(revision.entry) : null, doc: revision.doc, revisionId: revision.id, imported: false };
}

/** The main page a discussion belongs to, redirects followed; null when there is none (or it is not shown). */
async function discussedPage(name: string): Promise<LivePage | null> {
  let live = await getLivePage(name);
  if (live && "redirect" in live) live = await getLivePage(live.redirect);
  return live && !("redirect" in live) && !live.talk && !NO_TALK.has(live.page.slug) ? live : null;
}

/**
 * `Diskusjon:<name>`: the old wiki's discussion filed under that name (or an
 * old address of one), else the discussion of the page called that, empty
 * until someone saves it.
 */
async function getLiveTalk(requested: string, name: string): Promise<LivePage | { redirect: string } | null> {
  let slug = archiveIndex().talk.get(nameKey(name)) ?? null;
  if (!slug) {
    const page = await discussedPage(name);
    if (!page) return null;
    slug = talkSlug(page.page.slug);
  }
  if (slug !== decode(requested).trim()) return { redirect: slug };

  const main = await discussedPage(mainOfTalk(slug)!);
  const talk: TalkOf = { main: main ? { slug: main.page.slug, title: main.page.title, place: main.entry !== null } : null };
  const archived = getArchivedTalk(slug);
  const revision = await latestRevision(slug);
  if (revision) return { page: revision.detail, entry: null, doc: revision.doc, revisionId: revision.id, imported: archived !== null, talk };
  if (archived) return { page: buildFromDoc(slug, archived.doc, archived.updatedAt).detail, entry: null, doc: archived.doc, revisionId: null, imported: true, talk };
  const doc = newDoc("article", `Diskusjon:${main!.page.title}`);
  return { page: buildFromDoc(slug, doc, null).detail, entry: null, doc, revisionId: null, imported: false, talk };
}

/** A main page's discussion: its slug, and whether anything is written in it. Null for the old front page. */
export async function talkOf(mainSlug: string): Promise<{ slug: string; exists: boolean } | null> {
  if (NO_TALK.has(mainSlug)) return null;
  const slug = talkSlug(mainSlug);
  const revision = await latestRevision(slug);
  return { slug, exists: revision ? revision.detail.blocks.length > 0 : getArchivedTalk(slug) !== null };
}

/** A page link target → slug of a page that exists (imported or created here), a discussion, a profile or a project page. */
export async function findLiveSlug(target: string): Promise<string | null> {
  const namespaced = resolveInNamespace(target);
  if (namespaced !== undefined) {
    if (namespaced) return namespaced;
    // The discussion of a page created on the site.
    const split = splitNamespace(target)!;
    const main = split.ns === "talk" ? await createdSlug(split.rest) : null;
    return main ? talkSlug(main) : null;
  }
  const resolved = resolveSlug(target);
  if (resolved) return "redirect" in resolved ? resolved.redirect : resolved.page.slug;
  return createdSlug(target);
}

/** Stored media paths, for checking links and images in submitted pages. */
let mediaPaths: Set<string> | null = null;
export function getMediaPaths(): Set<string> {
  mediaPaths ??= new Set([...getMediaIndex().values()].map((value) => value[0]));
  return mediaPaths;
}

const overlays = cache(async () => withoutHiddenMainPictures(await editedSummaries()));

export async function getLiveEntries(): Promise<EntrySummary[]> {
  const edited = await overlays();
  if (edited.size === 0) return getEntries();
  const entries = getEntries().filter((entry) => !edited.has(entry.slug));
  for (const { entry } of edited.values()) if (entry) entries.push(enrichEntry(entry));
  return entries.sort((a, b) => a.title.localeCompare(b.title, "nb"));
}

export async function getLiveArticles(): Promise<ArticleSummary[]> {
  const edited = await overlays();
  if (edited.size === 0) return getArticles();
  const articles = getArticles().filter((article) => !edited.has(article.slug));
  for (const { article } of edited.values()) if (article && !isProjectSlug(article.slug)) articles.push(article);
  return articles.sort((a, b) => a.title.localeCompare(b.title, "nb"));
}

/** A discussion's line in the list; null when nothing is written in it. */
function discussionSummary(slug: string, doc: PageDoc, updatedAt: string | null): DiscussionSummary | null {
  const built = buildFromDoc(slug, doc, updatedAt);
  if (built.detail.blocks.length === 0) return null;
  const name = mainOfTalk(slug)!;
  const resolved = resolveSlug(name);
  const main = resolved ? ("redirect" in resolved ? resolved.redirect : resolved.page.slug) : null;
  return {
    slug,
    title: built.detail.title.replace(/^Diskusjon:\s*/, "") || name.replaceAll("_", " "),
    excerpt: built.article?.excerpt ?? null,
    updatedAt,
    about: main ? (getEntry(main)?.kind ?? "article") : null,
  };
}

let archivedDiscussions: Map<string, DiscussionSummary> | null = null;

/**
 * Every discussion with something written in it, newest first: the old
 * wiki's, with versions saved here laid over them, and those started here.
 */
export async function getLiveDiscussions(): Promise<DiscussionSummary[]> {
  archivedDiscussions ??= new Map(
    archivedDocs().flatMap(({ slug, page, kind }) => {
      const summary = kind === "talk" ? discussionSummary(slug, page.doc, page.updatedAt) : null;
      return summary ? [[slug, summary] as const] : [];
    })
  );
  const found = new Map(archivedDiscussions);
  for (const { slug, doc, createdAt } of await savedDiscussions()) {
    const summary = discussionSummary(slug, doc, createdAt);
    if (summary) found.set(slug, summary);
    else found.delete(slug);
  }
  return [...found.values()].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || a.title.localeCompare(b.title, "nb"));
}
