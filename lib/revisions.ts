/**
 * Page versions saved on the site.
 *
 * Every save is a new row in `revisions`; nothing is updated or deleted, so
 * any earlier version can be restored. A row stores the page document as
 * JSON in `raw_text` and the rendered page beside it. Rows saved before page
 * documents existed hold wikitext in `raw_text`; they are read through their
 * rendered page (`detail_json`) instead. An imported page's first version is
 * its document in `content/docs.json`; a page created on the site starts
 * with its first row here.
 */
import { springLayout } from "@/lib/content/spring-layout";
import { db } from "@/lib/db";
import { lookupKey } from "@/lib/content/load";
import type { ArticleSummary, EntryDetail, EntrySummary } from "@/lib/content/types";
import { type BuiltPage, type PageDoc, buildFromDoc, docFromDetail, isPageDoc } from "@/lib/doc/page-doc";
import { claimPictures } from "@/lib/page-pictures";
import { PREFIX, isTalkSlug } from "@/lib/wiki-namespaces";

export { writingAvailable as editingAvailable } from "@/lib/db";

export const MAX_DOC_LENGTH = 400_000;
export const MAX_COMMENT_LENGTH = 200;

export type Revision = {
  id: number;
  slug: string;
  parentId: number | null;
  comment: string | null;
  createdAt: string;
  length: number;
};

export type LatestRevision = Revision & { doc: PageDoc; detail: EntryDetail; entry: EntrySummary | null; article: ArticleSummary | null };

const COLUMNS = "id, slug, parent_id, comment, created_at, length(raw_text) as text_length";

function toRevision(row: Record<string, unknown>): Revision {
  return {
    id: Number(row.id),
    slug: String(row.slug),
    parentId: row.parent_id === null ? null : Number(row.parent_id),
    comment: (row.comment as string | null) ?? null,
    createdAt: String(row.created_at),
    length: Number(row.text_length),
  };
}

/** The document a row holds; an old wikitext row is read through its rendered page. */
function rowDoc(raw: string, detailJson: string): PageDoc {
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (isPageDoc(parsed)) return parsed;
    } catch {
      // wikitext that happens to start with "{" ({{Infoboks …)
    }
  }
  return docFromDetail(JSON.parse(detailJson) as EntryDetail);
}

/** The newest saved version of a page, or null when it has never been saved here. */
export async function latestRevision(slug: string): Promise<LatestRevision | null> {
  const result = await (await db()).execute({
    sql: `select ${COLUMNS}, raw_text, detail_json, entry_json, article_json from revisions where slug = ? order by id desc limit 1`,
    args: [slug],
  });
  const row = result.rows[0];
  if (!row) return null;
  const saved = rowDoc(String(row.raw_text), String(row.detail_json));
  const doc = springLayout(slug, Number(row.id), saved);
  return {
    ...toRevision(row),
    doc,
    detail: doc === saved ? JSON.parse(String(row.detail_json)) as EntryDetail : buildFromDoc(slug, doc, String(row.created_at)).detail,
    entry: row.entry_json ? (JSON.parse(String(row.entry_json)) as EntrySummary) : null,
    article: row.article_json ? (JSON.parse(String(row.article_json)) as ArticleSummary) : null,
  };
}

/** Discussions are saved as pages too (`Diskusjon:<slug>`); they are kept off the map, the place and article lists and the search (their own tab on /oversikt reads `savedDiscussions`). */
const NOT_TALK = `slug not like '${PREFIX.talk}%'`;

/** The newest summary of every page saved here, for the map and the lists. Discussions are left out. */
export async function editedSummaries(): Promise<Map<string, { entry: EntrySummary | null; article: ArticleSummary | null }>> {
  const result = await (await db()).execute(`select slug, entry_json, article_json from revisions where id in (select max(id) from revisions where ${NOT_TALK} group by slug)`);
  return new Map(
    result.rows.map((row) => [
      String(row.slug),
      {
        entry: row.entry_json ? (JSON.parse(String(row.entry_json)) as EntrySummary) : null,
        article: row.article_json ? (JSON.parse(String(row.article_json)) as ArticleSummary) : null,
      },
    ])
  );
}

/** The newest version of every discussion saved here, as a document. Discussions store no summary, so the list builds one from this. */
export async function savedDiscussions(): Promise<Array<{ slug: string; doc: PageDoc; createdAt: string }>> {
  const result = await (await db()).execute(
    `select slug, raw_text, detail_json, created_at from revisions where id in (select max(id) from revisions where slug like '${PREFIX.talk}%' group by slug)`
  );
  return result.rows.map((row) => ({ slug: String(row.slug), doc: rowDoc(String(row.raw_text), String(row.detail_json)), createdAt: String(row.created_at) }));
}

/** The id of the newest version saved here, of any page; 0 when none is. Versions are never changed or deleted, so a higher id is the only sign of a change. */
export async function latestRevisionId(): Promise<number> {
  const result = await (await db()).execute("select max(id) as id from revisions");
  return Number(result.rows[0]?.id ?? 0);
}

/**
 * The newest version of every page saved after version `afterId`, as a
 * document with its summaries, for the full-text search
 * (`lib/content/search-index.ts`). Discussions are left out.
 */
export async function savedPagesSince(afterId: number): Promise<Array<{ id: number; slug: string; doc: PageDoc; entry: EntrySummary | null; article: ArticleSummary | null }>> {
  const result = await (await db()).execute({
    sql: `select id, slug, raw_text, detail_json, entry_json, article_json from revisions where id in (select max(id) from revisions where id > ? and ${NOT_TALK} group by slug)`,
    args: [afterId],
  });
  return result.rows.map((row) => ({
    id: Number(row.id),
    slug: String(row.slug),
    doc: springLayout(String(row.slug), Number(row.id), rowDoc(String(row.raw_text), String(row.detail_json))),
    entry: row.entry_json ? (JSON.parse(String(row.entry_json)) as EntrySummary) : null,
    article: row.article_json ? (JSON.parse(String(row.article_json)) as ArticleSummary) : null,
  }));
}

export async function listRevisions(slug: string): Promise<Revision[]> {
  const result = await (await db()).execute({ sql: `select ${COLUMNS} from revisions where slug = ? order by id desc limit 500`, args: [slug] });
  return result.rows.map(toRevision);
}

/** One saved version as a document. */
export async function revisionDoc(slug: string, id: number): Promise<PageDoc | null> {
  const result = await (await db()).execute({ sql: "select raw_text, detail_json from revisions where slug = ? and id = ?", args: [slug, id] });
  const row = result.rows[0];
  return row ? rowDoc(String(row.raw_text), String(row.detail_json)) : null;
}

/**
 * The slug of a page that exists only here (created on the site), matched
 * the way imported titles are: case and spaces or underscores ignored.
 * Never a discussion.
 */
export async function createdSlug(requested: string): Promise<string | null> {
  const key = lookupKey(requested);
  const client = await db();
  let decoded = requested;
  try {
    decoded = decodeURIComponent(requested);
  } catch {
    // keep as is
  }
  const exact = await client.execute({ sql: `select slug from revisions where slug = ? and ${NOT_TALK} limit 1`, args: [decoded.trim().replace(/[\s_]+/g, "_")] });
  if (exact.rows[0]) return String(exact.rows[0].slug);
  // SQLite's lower() only knows A–Z, so names with Æ, Ø or Å are compared here.
  const all = await client.execute(`select distinct slug from revisions where ${NOT_TALK}`);
  return all.rows.map((row) => String(row.slug)).find((slug) => lookupKey(slug) === key) ?? null;
}

export class StaleEditError extends Error {
  constructor(readonly latestId: number | null) {
    super("Siden er endret etter at du begynte å redigere.");
  }
}

export class SlugTakenError extends Error {
  constructor() {
    super("Det finnes allerede en side med dette navnet.");
  }
}

/**
 * Save a new version. `parentId` is the version the editor started from
 * (null for the first version: the imported one, or none for a new page).
 * If someone saved in between, nothing is written and StaleEditError says
 * which version is newest. `create` refuses a slug that already has versions.
 */
export async function saveRevision(input: {
  slug: string;
  doc: PageDoc;
  comment: string | null;
  parentId: number | null;
  author?: string;
  create?: boolean;
  /** Filled in before saving, e.g. the county of a new position. */
  prepare?: (built: BuiltPage) => Promise<BuiltPage>;
}) {
  const createdAt = new Date().toISOString();
  let built = buildFromDoc(input.slug, input.doc, createdAt);
  // A discussion has no place on the map or in the lists, so it stores no summary.
  if (isTalkSlug(input.slug)) built = { ...built, entry: null, article: null };
  else if (input.prepare) built = await input.prepare(built);
  const client = await db();
  const tx = await client.transaction("write");
  try {
    const latest = await tx.execute({ sql: "select max(id) as id from revisions where slug = ?", args: [input.slug] });
    const latestId = latest.rows[0]?.id == null ? null : Number(latest.rows[0].id);
    if (input.create && latestId !== null) throw new SlugTakenError();
    if (latestId !== input.parentId) throw new StaleEditError(latestId);
    const inserted = await tx.execute({
      sql: `insert into revisions (slug, parent_id, raw_text, comment, detail_json, entry_json, article_json, created_at)
            values (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        input.slug,
        input.parentId,
        JSON.stringify(input.doc),
        input.comment,
        JSON.stringify(built.detail),
        built.entry ? JSON.stringify(built.entry) : null,
        built.article ? JSON.stringify(built.article) : null,
        createdAt,
      ],
    });
    const id = Number(inserted.lastInsertRowid);
    if (input.author) await tx.execute({ sql: "insert into revision_authors values(?,?)", args: [id, input.author] });
    // Pictures uploaded into the page are kept from now on (PicturesNotFound if one is gone).
    await claimPictures(tx, id, input.slug, input.doc);
    await tx.commit();
    return { id, built };
  } catch (error) {
    await tx.rollback().catch(() => undefined);
    throw error;
  } finally {
    tx.close();
  }
}
