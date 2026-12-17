/** Resolve read-only MediaWiki links to local destinations. No input URL is forwarded. */
import { accountsEnabled } from "@/lib/accounts/enabled";
import { resolveKnownSlug } from "@/lib/content/namespaces";
import { historyFor, oldWikiHistories } from "@/lib/history";
import { mediaUrl } from "@/lib/media-url";
import { isProjectSlug, nameKey, readingHref, splitNamespace, wikiHref } from "@/lib/wiki-namespaces";
import { linkIndex } from "./index";
import { descriptionOnly, fileByName, filePage, fileTitle } from "./media";
import { replacement } from "./shortcuts";

function special(title: string, query: URLSearchParams): string | null {
  const [, which, rest] = /^(?:spesial|special):([^/]+)(?:\/(.+))?$/i.exec(title) ?? [];
  if (!which) return null;
  const key = nameKey(which).replaceAll(" ", "");
  if (["sisteendringer", "recentchanges", "nyeartikler", "nyesider", "newpages"].includes(key)) return "/siste-endringer";
  if (["filliste", "listfiles", "nyefiler", "newimages"].includes(key)) return "/bilder";
  if (["kategorier", "categories", "allesider", "allpages"].includes(key)) return "/oversikt";
  if (["søk", "search"].includes(key)) return searchHref(query.get("search") || rest);
  if (["logginn", "userlogin", "opprettkonto", "createaccount"].includes(key)) return accountsEnabled ? "/konto" : null;
  if (!rest) return null;
  if (["bidrag", "contributions"].includes(key)) {
    const slug = resolveKnownSlug("Bruker:" + rest);
    return slug ? wikiHref(slug) : null;
  }
  if (["filsti", "filepath", "redirect"].includes(key)) return mediaUrl(fileByName(rest.replace(/^file\//i, "")));
  if (["permanentlenke", "permalink", "permanentlink", "permanentlenkje"].includes(key)) return revisionHref("", rest, null);
  if (["diff", "forskjell"].includes(key)) {
    const ids = rest.split("/");
    return ids.length === 1 ? revisionHref("", null, rest) : ids.length === 2 ? revisionHref("", ids[0], ids[1]) : null;
  }
  return null;
}

const searchHref = (term?: string | null) => term ? "/sok?q=" + encodeURIComponent(term.replaceAll("_", " ").slice(0, 100)) : "/sok";
const validId = (id: string) => /^[1-9]\d{0,14}$/.test(id);

let revisionTitles: Map<number, string> | undefined;
function titleForRevision(id: number) {
  if (!revisionTitles) {
    revisionTitles = new Map(linkIndex().revisions);
    for (const [slug, history] of Object.entries(oldWikiHistories())) {
      for (const version of history.revisions) revisionTitles.set(version.id, slug);
    }
  }
  return revisionTitles.get(id);
}

/** Pre-reinstall IDs can refer to unrelated pages. Require both parts of a citation to agree. */
function revisionHref(title: string, oldid: string | null, diff: string | null): string | null {
  const id = oldid || diff;
  if (!id || !validId(id)) return null;
  const recorded = titleForRevision(Number(id));
  // The one exported revision of a redirect is the redirect itself. Its
  // number cannot be found in the destination article's own history.
  if (recorded && diff === null && (!title || title === recorded) && !splitNamespace(recorded) && !Object.hasOwn(oldWikiHistories(), recorded)) {
    const redirect = replacement(recorded);
    if (redirect) return redirect;
  }
  const slug = resolveKnownSlug(title || recorded || "");
  if (slug && splitNamespace(slug)?.ns !== "profile") {
    const history = historyFor(slug);
    const href = wikiHref(slug) + "/historikk";
    const unavailable = href + "?mangler=" + id;
    const key = (n: number) => n === history?.base ? "import" : "w" + n;
    // Only the imported snapshot of the public project pages is available.
    if (!history) {
      return recorded && resolveKnownSlug(recorded) === slug && isProjectSlug(slug) && !diff ? href + "?vis=import" : unavailable;
    }
    const versions = history.revisions;
    const pos = versions.findIndex(v => v.id === Number(id));
    if (pos < 0) return unavailable;
    if (diff === null) return href + "?vis=" + key(Number(id));
    const other = !oldid || diff === "prev" ? pos + 1
      : diff === "next" ? pos - 1
      : diff === "cur" ? 0
      : validId(diff) ? versions.findIndex(v => v.id === Number(diff)) : -1;
    if (!versions[other]) return unavailable;
    if (other === pos) return href + "?vis=" + key(Number(id));
    return href + "?fra=" + key(versions[Math.max(pos, other)].id) + "&til=" + key(versions[Math.min(pos, other)].id);
  }
  if (!recorded || diff !== null || (title && title.replaceAll(" ", "_") !== recorded)) return null;
  // Only the latest description, public profile or redirect was imported.
  if (oldWikiHistories()[recorded]) return null;
  return readHref(recorded);
}

function readHref(title: string) {
  const file = filePage(title);
  if (file) return wikiHref(fileTitle(file));
  const description = descriptionOnly(title);
  if (description) return wikiHref(description.slug);
  const mapped = replacement(title);
  if (mapped) return mapped;
  const slug = resolveKnownSlug(title);
  if (slug === "Forside") return "/oversikt";
  if (slug) return readingHref(slug);
  return null;
}

/** Entry point for script URLs, titles containing literal slashes and action links. */
export function legacyHref(rawTitle: string, query: URLSearchParams): string | null {
  const pageId = query.get("curid");
  const byId = pageId && validId(pageId) ? linkIndex().pages.get(Number(pageId)) : null;
  if (pageId && !byId) return null;
  const title = (byId || rawTitle || query.get("title") || "").trim().replace(/^:/, "").replace(/\s+/g, "_").normalize();
  if (title.length > 512 || /[\\\u0000-\u001f]/.test(title) || title.split("/").some(part => part === "." || part === "..")) return null;
  if (query.has("oldid") || query.has("diff")) return revisionHref(title, query.get("oldid"), query.get("diff"));
  if (/^(spesial|special):/i.test(title)) return special(title, query);
  if (query.has("search")) return searchHref(query.get("search"));
  if (!title) return "/oversikt";
  const action = query.get("action");
  if (action === "history" || action === "edit" || action === "submit") {
    const slug = resolveKnownSlug(title);
    if (slug && splitNamespace(slug)?.ns !== "profile" && slug !== "Forside") {
      if (action === "history") return wikiHref(slug) + "/historikk";
      if (!isProjectSlug(slug)) return wikiHref(slug) + "/rediger";
    }
  }
  return readHref(title);
}
