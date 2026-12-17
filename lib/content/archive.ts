/**
 * The old wiki's pages besides its main pages, as converted by
 * `scripts/wiki/archive.ts` into content/archive/ (docs/talk-and-profiles.md):
 *
 *   talk.json     discussions, each the first version of an editable page
 *   project.json  the four project pages shown (Om, Dykkepedia Team, Nyhetsbrev 1, Tillatelser)
 *   people.json   one record per contributor: edits, uploads and user page
 *
 * Data only; how link targets find these pages is in lib/content/namespaces.ts.
 * Server and scripts only (reads files).
 */
import fs from "node:fs";
import path from "node:path";
import type { PageDoc } from "@/lib/doc/page-doc";
import { aboutPage } from "./about";
import { ABOUT_SLUG, PREFIX, nameKey, userKey } from "@/lib/wiki-namespaces";

const ARCHIVE_DIR = path.join(process.cwd(), "content", "archive");

/**
 * Profiles show the person's old user page as dykkepedia.com showed it. Owner,
 * 2026-12-05: "lose nothing", though several hold birth dates and home towns
 * and some were written by someone else. Spam accounts are never in
 * people.json; technical (.js/.css) and empty user pages are listed there
 * under `hidden`, not shown.
 */
export const SHOW_USER_PAGE_TEXT = true;

/** A page as the old wiki had it last, converted. `source` is its title there. */
export type ArchivedPage = { updatedAt: string | null; source: string; doc: PageDoc };

export type TalkFile = {
  /** Discussion slug → discussion. A discussion of a page that was renamed is filed under the page's name now. */
  pages: Record<string, ArchivedPage>;
  /** Other old addresses of a discussion → its slug. */
  redirects: Record<string, string>;
};

export type ProjectFile = { pages: Record<string, ArchivedPage> };

/** [index into `pages`, day (YYYY-MM-DD), edit comment]. */
export type EditRow = [number, string, string?];
/** [file name, day uploaded, description given at upload]. */
export type UploadRow = [string, string, string?];

export type PersonRecord = {
  name: string;
  /** Newest first. */
  edits: EditRow[];
  /** Newest first. */
  uploads: UploadRow[];
  /** Their user page as the old wiki had it last; `by` is who wrote that version (null: anonymous). */
  userPage: { updatedAt: string; by: string | null; doc: PageDoc } | null;
  /** Pages of theirs that are kept in the archive but not shown, and why. */
  hidden?: Array<{ title: string; reason: string }>;
};

export type PeopleFile = {
  /** Every page someone edited: [title on the old wiki, namespace number]. */
  pages: Array<[string, number]>;
  /** Profile slug (`Bruker:Name`) → person. */
  people: Record<string, PersonRecord>;
};

function readJson<T>(file: string, fallback: T): T {
  const full = path.join(ARCHIVE_DIR, file);
  if (!fs.existsSync(full)) return fallback;
  return JSON.parse(fs.readFileSync(full, "utf8")) as T;
}

/** The names a link can use for each namespace, keyed by the name after the prefix (`nameKey`; `userKey` for people) → slug. */
export type ArchiveIndex = {
  talk: Map<string, string>;
  profile: Map<string, string>;
  project: Map<string, string>;
};

/**
 * The lookup tables. `archive.ts` builds them from what it is about to write,
 * so the converter links exactly what the site will find.
 */
export function indexArchive(input: { talkSlugs: string[]; talkRedirects: Record<string, string>; profileSlugs: string[]; projectSlugs: string[] }): ArchiveIndex {
  const byName = (slugs: string[], prefix: string, key = nameKey) => new Map(slugs.map((slug) => [key(slug.slice(prefix.length)), slug]));
  const talk = byName(input.talkSlugs, PREFIX.talk);
  for (const [from, to] of Object.entries(input.talkRedirects)) if (!talk.has(nameKey(from.slice(PREFIX.talk.length)))) talk.set(nameKey(from.slice(PREFIX.talk.length)), to);
  return { talk, profile: byName(input.profileSlugs, PREFIX.profile, userKey), project: byName(input.projectSlugs, PREFIX.project) };
}

type Store = { talk: TalkFile; project: ProjectFile; people: PeopleFile; index: ArchiveIndex };
let store: Store | null = null;

function load(): Store {
  if (store) return store;
  const talk = readJson<TalkFile>("talk.json", { pages: {}, redirects: {} });
  const project = readJson<ProjectFile>("project.json", { pages: {} });
  const people = readJson<PeopleFile>("people.json", { pages: [], people: {} });
  const index = indexArchive({
    talkSlugs: Object.keys(talk.pages),
    talkRedirects: talk.redirects,
    profileSlugs: Object.keys(people.people),
    projectSlugs: [ABOUT_SLUG, ...Object.keys(project.pages)],
  });
  store = { talk, project, people, index };
  return store;
}

export const archiveIndex = () => load().index;

/** Every archived page with a document of its own, by slug: discussions, project pages, user pages. */
export function archivedDocs(): Array<{ slug: string; page: ArchivedPage; kind: "talk" | "project" | "profile" }> {
  const { talk, project, people } = load();
  return [
    ...Object.entries(talk.pages).map(([slug, page]) => ({ slug, page, kind: "talk" as const })),
    ...Object.entries(project.pages).map(([slug, page]) => ({ slug, page, kind: "project" as const })),
    ...Object.entries(people.people).flatMap(([slug, person]) =>
      person.userPage ? [{ slug, page: { updatedAt: person.userPage.updatedAt, source: "", doc: person.userPage.doc }, kind: "profile" as const }] : []
    ),
  ];
}

/** An archived discussion by its slug. */
export function getArchivedTalk(slug: string): ArchivedPage | null {
  return load().talk.pages[slug] ?? null;
}

export function projectTitle(slug: string, doc: PageDoc) {
  return slug === "Dykkepedia:Om" ? "Om Dykkepedia (2010)" : doc.title;
}

/** Only the public project pages belong in search. Profiles and discussions stay out. */
export function projectArticles() {
  return Object.entries({ [ABOUT_SLUG]: aboutPage, ...load().project.pages }).map(([slug, { doc }]) => ({
    slug,
    title: projectTitle(slug, doc),
    doc,
  }));
}

export function getProjectPage(slug: string) {
  if (slug === ABOUT_SLUG) return aboutPage;
  return load().project.pages[slug] ?? null;
}

export function getPerson(slug: string): PersonRecord | null {
  return load().people.people[slug] ?? null;
}

/** Title and namespace of a page in the edit lists. */
export function editedPage(index: number): [string, number] | null {
  return load().people.pages[index] ?? null;
}
