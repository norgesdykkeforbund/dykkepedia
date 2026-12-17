import { DYKKEPEDIA_ORIGIN } from "@/lib/club-sites";
import { getLivePage } from "@/lib/content/live";
import { pageVersions, recentChanges } from "@/lib/history";
import { versionHref, type Version } from "@/lib/version";

type Entry = Pick<Version, "at" | "by" | "comment"> & { title: string; href: string };

const xml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const url = (path: string) => xml(new URL(path, DYKKEPEDIA_ORIGIN).href);

/** Existing readers subscribe to both site changes and a single page's history. */
export async function historyFeed(destination: string, format: string): Promise<Response | null> {
  if (format !== "atom" && format !== "rss") return null;
  let title: string;
  let entries: Entry[];
  if (destination === "/siste-endringer") {
    title = "Dykkepedia – Siste endringer";
    entries = (await recentChanges(1, 50)).changes;
  } else {
    const slug = /^\/wiki\/([^/]+)\/historikk$/.exec(destination)?.[1];
    if (!slug) return null;
    const live = await getLivePage(decodeURIComponent(slug));
    if (!live || "redirect" in live) return null;
    const page = live.page;
    title = "Dykkepedia – " + page.title;
    const versions = await pageVersions(page.slug, { imported: live.imported, saved: live.revisionId !== null });
    entries = versions.slice(0, 50).map((version, index) => ({
      ...version, title: page.title, href: versionHref(page.slug, versions, index),
    }));
  }
  const atom = format === "atom";
  const items = entries.map(entry => {
    const author = xml(entry.by?.name || "anonym");
    const link = url(entry.href);
    const date = new Date(entry.at ?? 0);
    const summary = xml(entry.comment || "Uten kommentar");
    const label = xml(entry.title) + " · " + author;
    return atom
      ? `<entry><title>${label}</title><link href="${link}"/><id>${link}</id><updated>${date.toISOString()}</updated><author><name>${author}</name></author><summary>${summary}</summary></entry>`
      : `<item><title>${label}</title><link>${link}</link><guid>${link}</guid><pubDate>${date.toUTCString()}</pubDate><description>${summary}</description></item>`;
  }).join("\n");
  const head = `<title>${xml(title)}</title>`;
  const link = url(destination);
  const updated = new Date(entries[0]?.at ?? 0).toISOString();
  const body = atom
    ? `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="nb">${head}<link href="${link}"/><id>${link}</id><updated>${updated}</updated>${items}</feed>`
    : `<rss version="2.0"><channel>${head}<link>${link}</link><description>${xml(title)}</description>${items}</channel></rss>`;
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n' + body, {
    headers: { "content-type": `application/${format}+xml; charset=utf-8`, "cache-control": "public, s-maxage=60", "x-robots-tag": "noindex" },
  });
}
