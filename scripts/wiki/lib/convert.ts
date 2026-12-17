/**
 * Old-wiki text → page document, the one entry point for every namespace.
 *
 *   convertWikitext(wikitext, namespace, title, options?) → PageDoc
 *
 * Namespace 0 (main pages) goes the way content/docs.json was made:
 * build-page.ts, then docFromDetail (as build-content.ts + migrate-to-docs.ts).
 * Namespaces 1 (Diskusjon), 2 (Bruker) and 4 (Dykkepedia) become articles
 * whatever template they hold; their links into those namespaces resolve
 * (lib/content/namespaces.ts) and signatures of IP addresses become "anonym".
 *
 * Links and pictures are resolved through a PageContext. Two are offered:
 *
 * - archiveDbContext(): the archive database, as build-content.ts has always
 *   resolved them. It reproduces content/docs.json from the same database.
 * - contentContext(): what the site has now (content/docs.json,
 *   redirects.json, media.json), the same lookup the save check uses. The
 *   default, and what the archive conversion uses.
 */
import { importDoc } from "./import-doc";
import { Database } from "bun:sqlite";
import path from "node:path";
import { imageSize } from "image-size";
import { getMediaIndex } from "@/lib/content/load";
import { importedSlug } from "@/lib/content/namespaces";
import { type PageDoc, docFromDetail } from "@/lib/doc/page-doc";
import { slugifyTitle } from "@/lib/utils";
import { type PageContext, buildPage, mediaKey } from "./content/build-page";

export type { PageContext } from "./content/build-page";

/* Contexts ---------------------------------------------------------------- */

export type PageRow = { id: number; title: string; slug: string; raw: string; redirect: string | null; updated: string | null };

export type ArchiveDb = {
  context: PageContext;
  /** Main pages (namespace 0) by title. */
  rows: PageRow[];
  /** Normalised file name → stored path, first by path. */
  mediaByKey: Map<string, string>;
  close: () => void;
};

/** The archive database's main pages and pictures (data/dykkepedia.sqlite, read-only). */
export function archiveDbContext(dbPath = process.env.ARCHIVE_DB ?? path.join(process.cwd(), "data", "dykkepedia.sqlite")): ArchiveDb {
  const db = new Database(dbPath, { readonly: true });
  const rows = db
    .query("select id, title, slug, raw_text as raw, redirect_title as redirect, updated_at as updated from pages where namespace = 0 order by title")
    .all() as PageRow[];
  const mediaRows = db.query("select filename_norm as norm, path from media_files where path like 'images/%' order by path").all() as Array<{ norm: string; path: string }>;

  const titleKey = (title: string) => title.replaceAll("_", " ").replace(/\s+/g, " ").trim();
  const exact = new Map<string, PageRow>();
  const loose = new Map<string, PageRow>();
  for (const row of rows) {
    exact.set(titleKey(row.title), row);
    loose.set(titleKey(row.title).toLocaleLowerCase("nb-NO"), row);
  }

  function findPage(title: string): PageRow | null {
    const key = titleKey(title);
    if (!key) return null;
    // MediaWiki treats the first letter as case-insensitive.
    const capitalised = key[0].toLocaleUpperCase("nb-NO") + key.slice(1);
    return exact.get(key) ?? exact.get(capitalised) ?? loose.get(key.toLocaleLowerCase("nb-NO")) ?? null;
  }

  function resolvePage(title: string): string | null {
    let row = findPage(title);
    for (let hops = 0; row?.redirect && hops < 5; hops += 1) row = findPage(row.redirect);
    return row && !row.redirect ? row.slug : null;
  }

  const mediaByKey = new Map<string, string>();
  // Stored keys may be decomposed; page text is composed (see mediaKey).
  for (const media of mediaRows) if (!mediaByKey.has(media.norm.normalize("NFC"))) mediaByKey.set(media.norm.normalize("NFC"), media.path);

  const resolveMedia = (file: string): string | null => mediaByKey.get(mediaKey(file)) ?? null;

  const dimensionQuery = db.query("select substr(content, 1, 524288) as head from media_files where path = ?");
  const dimensions = new Map<string, { width: number; height: number } | null>();
  function sizeOf(mediaPath: string) {
    if (dimensions.has(mediaPath)) return dimensions.get(mediaPath)!;
    const row = dimensionQuery.get(mediaPath) as { head: Uint8Array } | null;
    let size: { width: number; height: number } | null = null;
    try {
      if (row?.head) {
        const result = imageSize(row.head);
        if (result.width && result.height) {
          const rotated = (result.orientation ?? 1) >= 5;
          size = rotated ? { width: result.height, height: result.width } : { width: result.width, height: result.height };
        }
      }
    } catch {
      size = null;
    }
    dimensions.set(mediaPath, size);
    return size;
  }

  return { context: { resolvePage, resolveMedia, sizeOf }, rows, mediaByKey, close: () => db.close() };
}

/** Links and pictures as the site resolves them now, from content/. */
export function contentContext(): PageContext {
  const media = new Map([...getMediaIndex()].map(([key, value]) => [key.normalize("NFC"), value]));
  const byPath = new Map([...media.values()].map((value) => [value[0], value]));
  return {
    resolvePage: importedSlug,
    resolveMedia: (file) => media.get(mediaKey(file))?.[0] ?? null,
    sizeOf: (mediaPath) => {
      const value = byPath.get(mediaPath);
      return value?.length === 3 ? { width: value[1], height: value[2] } : null;
    },
  };
}

/* Conversion -------------------------------------------------------------- */

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const IPV6 = /^[0-9a-f:.]*:[0-9a-f:.]*$/i;
export const isIpAddress = (value: string) => IPV4.test(value.trim()) || IPV6.test(value.trim());

/** Any IP address in a text: used to refuse output that would show one. */
export const IP_IN_TEXT = /\b\d{1,3}(?:\.\d{1,3}){3}\b|\b(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}\b/i;

/**
 * Signatures and links that name an IP address ([[Spesial:Bidrag/1.2.3.4|1.2.3.4]],
 * [[Bruker:1.2.3.4]], [[Brukerdiskusjon:1.2.3.4|diskusjon]]) become "anonym".
 * The old wiki showed the address; this site never does.
 */
export function withoutIpLinks(wikitext: string): string {
  return wikitext.replace(
    /\[\[\s*:?\s*(?:spesial|special)\s*:\s*(?:bidrag|contributions)\s*\/\s*([^\]|]+)(?:\|([^\]]*))?\]\]|\[\[\s*:?\s*(?:bruker|user|brukerdiskusjon|user[ _]talk)\s*:\s*([^\]|]+)(?:\|([^\]]*))?\]\]/gi,
    (match, contributor?: string, contributorLabel?: string, user?: string) => {
      const name = (contributor ?? user ?? "").trim();
      if (!isIpAddress(name)) return contributor ? (contributorLabel ?? name) : match;
      return "anonym";
    }
  );
}

export const redirectTarget = (wikitext: string) => wikitext.trim().match(/^#(?:redirect|omdiriger(?:ing)?)\s*:?\s*\[\[([^\]|#]+)/i)?.[1]?.trim() ?? null;

export type ConvertOptions = {
  /** Default: contentContext(). */
  context?: PageContext;
  /** For namespaces other than 0: link targets in Bruker:, Diskusjon: and Dykkepedia: → slug (lib/content/namespaces.ts). */
  resolveNamespaced?: (target: string) => string | null | undefined;
  /** The slug the page is stored under (default: the title with underscores). */
  slug?: string;
  /** The document's title (default: the title without its namespace). */
  docTitle?: string;
  updated?: string | null;
};

let defaultContext: PageContext | null = null;

/** One page of old-wiki text → page document. Redirects are the caller's to handle (`redirectTarget`). */
export function convertWikitext(wikitext: string, namespace: number, title: string, options: ConvertOptions = {}): PageDoc {
  const context = options.context ?? (defaultContext ??= contentContext());
  if (namespace === 0) {
    const built = buildPage({ slug: options.slug ?? slugifyTitle(title), title, raw: wikitext, updated: options.updated ?? null }, context);
    const doc = importDoc(built.detail);
    return options.docTitle ? { ...doc, title: options.docTitle } : doc;
  }
  const name = title.replace(/^[^:]+:/, "");
  const built = buildPage(
    { slug: options.slug ?? slugifyTitle(title), title: name, raw: withoutIpLinks(wikitext), updated: options.updated ?? null },
    { ...context, resolveNamespaced: options.resolveNamespaced }
  );
  const doc = docFromDetail({ ...built.detail, kind: "article" });
  return { ...doc, title: options.docTitle ?? name };
}
