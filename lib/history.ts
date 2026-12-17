/**
 * Every version of a page, newest first: those saved on this site (the
 * `revisions` table) and the old wiki's (content/archive/history.json,
 * written by scripts/wiki/history.ts). The old wiki's newest version of an
 * imported page is the site's first version (content/docs.json): one version,
 * shown once, with the old wiki's author and summary. Older old-wiki versions
 * can be compared but not restored; their documents are in
 * content/archive/old-versions.json, read only by the history page.
 *
 * Works for any slug, discussion pages (`Diskusjon:<slug>`) included.
 * Server only.
 */
import { accountsEnabled } from "@/lib/accounts/enabled";
import fs from "node:fs";
import path from "node:path";
import { getArchivedTalk } from "@/lib/content/archive";
import { getImportedDoc, pageTitle } from "@/lib/content/load";
import { resolveInNamespace } from "@/lib/content/namespaces";
import { db } from "@/lib/db";
import type { PageDoc } from "@/lib/doc/page-doc";
import { profileSlug } from "@/lib/accounts/names";
import { revisionDoc } from "@/lib/revisions";
import { ABOUT_SLUG } from "@/lib/wiki-namespaces";
import { type Person, type Version, compareHref, wikiHref } from "@/lib/version";

/** One old-wiki revision, as content/archive/history.json holds it. */
export type OldRevision = { id: number; at: string; by?: Person; comment?: string; size: number; delta?: number; minor?: true };
type OldHistory = { base: number | null; revisions: OldRevision[] };

const ARCHIVE = path.join(process.cwd(), "content", "archive");
const readArchive = <T>(file: string, fallback: T): T => {
  const full = path.join(ARCHIVE, file);
  return fs.existsSync(full) ? (JSON.parse(fs.readFileSync(full, "utf8")) as T) : fallback;
};

let oldHistories: Record<string, OldHistory> | null = null;
/** Every page's old-wiki history, keyed by slug. */
export function oldWikiHistories(): Record<string, OldHistory> {
  oldHistories ??= readArchive<Record<string, OldHistory>>("history.json", {});
  return oldHistories;
}

// Discussions of renamed pages may be archived under their earlier title.
// Never attach a redirect page's history to an unrelated discussion.
function archiveTitle(slug: string) {
  return slug.startsWith("Diskusjon:") ? getArchivedTalk(slug)?.source.replaceAll(" ", "_") ?? slug : slug;
}

export function historyFor(slug: string) {
  return oldWikiHistories()[archiveTitle(slug)] ?? null;
}

let oldVersions: Record<string, Record<string, PageDoc | null>> | null = null;

const authorColumn = accountsEnabled ? "(select name from accounts a join revision_authors ra on ra.account=a.id where ra.revision=revisions.id) as author" : "null as author";
const authorOf = (name: unknown) => typeof name === "string" ? { name, slug: profileSlug(name) } : null;

type SiteRow = { author: string | null; id: number; comment: string | null; createdAt: string; size: number; isDoc: boolean };

async function siteRows(slug: string): Promise<SiteRow[]> {
  const result = await (await db()).execute({
    sql: `select ${authorColumn}, id, comment, created_at, length(raw_text) as size, substr(raw_text, 1, 1) = '{' as is_doc from revisions where slug = ? order by id desc limit 500`,
    args: [slug],
  });
  return result.rows.map((row) => ({
    id: Number(row.id),
    comment: (row.comment as string | null) ?? null,
    createdAt: String(row.created_at),
    size: Number(row.size),
    isDoc: Boolean(row.is_doc),
    author: row.author as string | null,
  }));
}

/**
 * A page's versions, newest first. `imported`: the page came from the old
 * wiki; `saved`: it has versions saved here (skips the query when it has not).
 */
export async function pageVersions(slug: string, { imported, saved }: { imported: boolean; saved: boolean }): Promise<Version[]> {
  const rows = saved ? await siteRows(slug) : [];
  const importedPage = imported ? getImportedDoc(slug) : null;
  const old = historyFor(slug);
  const base = old?.revisions.find((revision) => revision.id === old.base) ?? null;
  const importSize = importedPage ? JSON.stringify(importedPage.doc).length : null;

  const versions: Version[] = rows.map((row, index) => {
    const before = rows[index + 1];
    const delta = before ? (before.isDoc && row.isDoc ? row.size - before.size : null) : row.isDoc && importSize !== null ? row.size - importSize : null;
    const first = index === rows.length - 1 && !imported;
    return {
      key: String(row.id),
      source: "site",
      at: row.createdAt,
      by: authorOf(row.author),
      comment: row.comment ?? (first ? "Siden ble opprettet" : null),
      delta,
      restore: index === 0 ? null : row.id,
      current: index === 0,
    };
  });
  if (imported) {
    versions.push({
      key: "import",
      source: slug === ABOUT_SLUG ? "site" : "wiki",
      at: base?.at ?? importedPage?.updatedAt ?? null,
      by: base?.by ?? null,
      comment: slug === ABOUT_SLUG ? "Siden ble opprettet" : base ? (base.comment ?? null) : "Fra forrige versjon av Dykkepedia",
      delta: base?.delta ?? null,
      restore: rows.length > 0 ? "import" : null,
      current: rows.length === 0,
    });
  }
  for (const revision of old?.revisions ?? []) {
    if (imported && revision.id === old?.base) continue;
    versions.push({ key: `w${revision.id}`, source: "wiki", at: revision.at, by: revision.by ?? null, comment: revision.comment ?? null, delta: revision.delta ?? null, restore: null, current: false });
  }
  return versions;
}

/**
 * A version's document: undefined when there is no such version, null when
 * it cannot be shown (an old-wiki version that was only a redirect).
 */
export async function versionDoc(slug: string, key: string): Promise<PageDoc | null | undefined> {
  if (key === "import") return getImportedDoc(slug)?.doc;
  if (/^\d+$/.test(key)) return (await revisionDoc(slug, Number(key))) ?? undefined;
  if (/^w\d+$/.test(key)) {
    oldVersions ??= readArchive<Record<string, Record<string, PageDoc | null>>>("old-versions.json", {});
    const docs = oldVersions[archiveTitle(slug)];
    return docs && key.slice(1) in docs ? docs[key.slice(1)] : undefined;
  }
  return undefined;
}

/* Siste endringer -------------------------------------------------------------- */

/** One change anywhere on the site, for Siste endringer. */
export type Change = Omit<Version, "restore" | "current"> & {
  slug: string;
  title: string;
  /** What it changed, or the version itself when it is the page's first. */
  href: string;
  first: boolean;
};

let oldChanges: Change[] | null = null;
/** Every old-wiki revision of every page, newest first. */
function allOldChanges(): Change[] {
  if (oldChanges) return oldChanges;
  const list: Change[] = [];
  for (const [slug, history] of Object.entries(oldWikiHistories())) {
    // A discussion is listed only when the site shows it; one kept at an old address links to where it is now.
    const shownAt = slug.startsWith("Diskusjon:") ? resolveInNamespace(slug) : slug;
    if (!shownAt || !getImportedDoc(shownAt) || archiveTitle(shownAt) !== slug) continue;
    const title = pageTitle(slug) ?? slug.replaceAll("_", " ");
    history.revisions.forEach((revision, index) => {
      // The base is the imported version; the oldest has nothing before it to compare with.
      const key = revision.id === history.base ? "import" : `w${revision.id}`;
      const first = index === history.revisions.length - 1;
      const href = first ? `${wikiHref(shownAt)}/historikk?vis=${key}` : compareHref(shownAt, key);
      list.push({ slug, title, key, source: "wiki", at: revision.at, by: revision.by ?? null, comment: revision.comment ?? null, delta: revision.delta ?? null, href, first });
    });
  }
  oldChanges = list.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  return oldChanges;
}

/**
 * Page `page` (1-based) of every change on the site, newest first: the
 * versions saved here and, by date, the old wiki's.
 */
export async function recentChanges(page: number, perPage: number): Promise<{ changes: Change[]; total: number }> {
  const client = await db();
  const old = allOldChanges();
  const siteCount = Number((await client.execute("select count(*) as n from revisions")).rows[0]?.n ?? 0);
  const result = await client.execute({
    sql: `select ${authorColumn}, id, slug, comment, created_at, length(raw_text) as size, substr(raw_text, 1, 1) = '{' as is_doc,
            lag(id) over w as before_id, lag(length(raw_text)) over w as before_size, lag(substr(raw_text, 1, 1) = '{') over w as before_doc
          from revisions window w as (partition by slug order by id) order by id desc limit ?`,
    args: [page * perPage],
  });
  const site: Change[] = result.rows.map((row) => {
    const slug = String(row.slug);
    const imported = getImportedDoc(slug);
    const first = row.before_id === null;
    let delta: number | null = null;
    if (row.is_doc && !first && row.before_doc) delta = Number(row.size) - Number(row.before_size);
    else if (row.is_doc && first && imported) delta = Number(row.size) - JSON.stringify(imported.doc).length;
    const key = String(row.id);
    return {
      slug,
      title: pageTitle(slug) ?? slug.replaceAll("_", " "),
      key,
      source: "site",
      at: String(row.created_at),
      by: authorOf(row.author),
      comment: (row.comment as string | null) ?? (first && !imported ? "Siden ble opprettet" : null),
      delta,
      href: first && !imported ? `${wikiHref(slug)}/historikk?vis=${key}` : compareHref(slug, key),
      first: first && !imported,
    };
  });

  // Both lists are newest first: merge them as far as this page reaches.
  const merged: Change[] = [];
  let i = 0;
  let j = 0;
  while (merged.length < page * perPage && (i < site.length || j < old.length)) {
    if (j >= old.length || (i < site.length && (site[i].at ?? "") >= (old[j].at ?? ""))) merged.push(site[i++]);
    else merged.push(old[j++]);
  }
  return { changes: merged.slice((page - 1) * perPage), total: siteCount + old.length };
}
