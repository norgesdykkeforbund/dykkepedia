/**
 * One old-wiki revision of a page as a page document, made the way the
 * import made content/docs.json: wikitext → buildPage → docFromDetail.
 * Used for the old versions in the page history (scripts/wiki/history.ts).
 *
 * Links and pictures are resolved against what the site has now: the
 * archive database's main pages plus content/docs.json and redirects.json
 * (pages the sync added are only there), and content/media.json for the
 * pictures and their sizes. The database is only read.
 */
import { Database } from "bun:sqlite";
import fs from "node:fs";
import path from "node:path";
import { importDoc } from "./import-doc";
import { type PageDoc } from "@/lib/doc/page-doc";
import { type PageContext, buildPage, isRedirect, mediaKey } from "./content/build-page";

type Row = { title: string; slug: string; redirect: string | null };

/** Page and picture lookups for the converter, from the archive database and content/. */
export function siteContext(archiveDb: string, contentDir: string): PageContext {
  const db = new Database(archiveDb, { readonly: true });
  const rows = db.query("select title, slug, redirect_title as redirect from pages where namespace = 0").all() as Row[];
  db.close();
  const docs = JSON.parse(fs.readFileSync(path.join(contentDir, "docs.json"), "utf8")) as Record<string, { doc: PageDoc }>;
  const redirects = JSON.parse(fs.readFileSync(path.join(contentDir, "redirects.json"), "utf8")) as Record<string, string>;
  const media = JSON.parse(fs.readFileSync(path.join(contentDir, "media.json"), "utf8")) as Record<string, [string, number, number] | [string]>;

  const known = new Set(rows.map((row) => row.slug));
  for (const [slug, { doc }] of Object.entries(docs)) if (!known.has(slug)) rows.push({ title: doc.title, slug, redirect: null });
  for (const [from, to] of Object.entries(redirects)) if (!known.has(from) && !docs[from]) rows.push({ title: from.replaceAll("_", " "), slug: from, redirect: to.replaceAll("_", " ") });

  // As scripts/wiki/build-content.ts resolves them.
  const titleKey = (title: string) => title.replaceAll("_", " ").replace(/\s+/g, " ").trim();
  const exact = new Map<string, Row>();
  const loose = new Map<string, Row>();
  for (const row of rows) {
    if (!exact.has(titleKey(row.title))) exact.set(titleKey(row.title), row);
    if (!loose.has(titleKey(row.title).toLocaleLowerCase("nb-NO"))) loose.set(titleKey(row.title).toLocaleLowerCase("nb-NO"), row);
  }
  const findPage = (title: string): Row | null => {
    const key = titleKey(title);
    if (!key) return null;
    const capitalised = key[0].toLocaleUpperCase("nb-NO") + key.slice(1);
    return exact.get(key) ?? exact.get(capitalised) ?? loose.get(key.toLocaleLowerCase("nb-NO")) ?? null;
  };

  const sizes = new Map<string, { width: number; height: number } | null>();
  const byKey = new Map<string, string>();
  for (const [key, [mediaPath, width, height]] of Object.entries(media)) {
    byKey.set(key.normalize("NFC"), mediaPath);
    sizes.set(mediaPath, width && height ? { width, height } : null);
  }

  return {
    resolvePage(title) {
      let row = findPage(title);
      for (let hops = 0; row?.redirect && hops < 5; hops += 1) row = findPage(row.redirect);
      return row && !row.redirect ? row.slug : null;
    },
    resolveMedia: (file) => byKey.get(mediaKey(file)) ?? null,
    sizeOf: (mediaPath) => sizes.get(mediaPath) ?? null,
  };
}

/** A revision's text as a document, or null when the text is a redirect. */
export function revisionDoc(ctx: PageContext, revision: { slug: string; title: string; text: string; timestamp: string }): PageDoc | null {
  if (isRedirect(revision.text)) return null;
  const built = buildPage({ slug: revision.slug, title: revision.title, raw: revision.text, updated: revision.timestamp }, ctx);
  return importDoc(built.detail);
}
