/** Helpers shared by the routes that save pages, votes and comments. */
import { revalidatePath } from "next/cache";
import { clubSiteOfClub, clubSiteOfPage } from "@/lib/club-sites";
import { CHECKIN_KINDS } from "@/lib/checkins/rules";
import { findLiveSlug, getLivePage } from "@/lib/content/live";
import { ABOUT_SLUG, mainOfTalk, wikiHref } from "@/lib/wiki-namespaces";

/** Refresh the cached page and the lists that show it. A discussion also refreshes its page, which says whether there is one, and is not on the map. */
export function revalidatePage(slug: string) {
  if (slug === ABOUT_SLUG) revalidatePath("/om");
  const main = mainOfTalk(slug);
  for (const page of main === null ? [slug] : [slug, main]) {
    for (const path of new Set([`/wiki/${page}`, `/wiki/${encodeURIComponent(page)}`, wikiHref(page)])) revalidatePath(path);
  }
  revalidatePath("/oversikt");
  if (main === null) revalidatePath("/");
  // A club's own pages, or its Dykkepedia page, are also read in tabs at /klubb/… and on the club's own host
  // (lib/club-sites.ts). A pattern is the route's file path, its group included.
  if (clubSiteOfPage(slug) || clubSiteOfClub(slug)) {
    revalidatePath("/(dykkepedia)/klubb/[club]/[[...tab]]", "page");
    revalidatePath("/(klubbside)/klubbside/[club]/[[...tab]]", "page");
  }
}

/**
 * Page links are checked against every page, created ones included. Those
 * lookups are async, so the targets in the document are resolved up front.
 */
export async function pageResolver(doc: unknown): Promise<(target: string) => string | null> {
  const targets = new Set<string>();
  JSON.stringify(doc ?? null, (_key, value) => {
    if (value && typeof value === "object" && value.t === "link" && value.kind === "page" && typeof value.href === "string" && targets.size < 300) targets.add(value.href.trim());
    return value;
  });
  const found = new Map<string, string | null>();
  await Promise.all([...targets].map(async (target) => found.set(target, await findLiveSlug(target))));
  return (target) => found.get(target) ?? null;
}

/** The slug of a place (not an article) that exists, for votes and comments. */
export async function placeSlug(requested: string): Promise<string | null> {
  const live = await getLivePage(requested);
  return live && !("redirect" in live) && live.entry ? live.page.slug : null;
}

/** A place that exists, and whether it takes check-ins (dive sites and wrecks). */
export async function checkinPlace(requested: string): Promise<{ slug: string; checkins: boolean } | null> {
  const live = await getLivePage(requested);
  if (!live || "redirect" in live || !live.entry) return null;
  return { slug: live.page.slug, checkins: CHECKIN_KINDS.has(live.page.kind) };
}
