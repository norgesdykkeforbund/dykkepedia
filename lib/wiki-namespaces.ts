/**
 * The old wiki's namespaces this site shows besides its main pages
 * (docs/talk-and-profiles.md):
 *
 *   Diskusjon:<page>   the discussion of a page, editable   /wiki/Diskusjon:Katja
 *   Bruker:<name>      a contributor's profile, read-only    /wiki/Bruker:HenningS
 *   Dykkepedia:<page>  four of the old project pages         /wiki/Dykkepedia:Om
 *
 * Link targets come in the old wiki's spellings (`User:`, `bruker:`,
 * `Dykkepedia.com:`, a leading colon); slugs use the names above. No
 * server-only imports: client components build addresses with this too.
 */
export type Namespace = "talk" | "profile" | "project";

export const PREFIX: Record<Namespace, string> = { talk: "Diskusjon:", profile: "Bruker:", project: "Dykkepedia:" };

export const ABOUT_SLUG = PREFIX.project + "Om_nettstedet";
export const isProjectSlug = (slug: string) => slug.startsWith(PREFIX.project);
export const readingHref = (slug: string) => slug === ABOUT_SLUG ? "/om" : wikiHref(slug);

const ALIASES: Array<[RegExp, Namespace]> = [
  [/^(?:diskusjon|talk)\s*:\s*/i, "talk"],
  [/^(?:bruker|user)\s*:\s*/i, "profile"],
  [/^(?:dykkepedia(?:\.com)?|project)\s*:\s*/i, "project"],
];

export function decodedTitle(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** A slug or link target in one of the namespaces above: which, and the name after the prefix. Null for main pages. */
export function splitNamespace(target: string): { ns: Namespace; rest: string } | null {
  const value = decodedTitle(target).trim().replace(/^:\s*/, "");
  for (const [pattern, ns] of ALIASES) {
    const match = value.match(pattern);
    if (match) {
      const rest = value.slice(match[0].length).trim();
      return rest ? { ns, rest } : null;
    }
  }
  return null;
}

export const isTalkSlug = (slug: string) => slug.startsWith(PREFIX.talk);

/** The discussion of a main page: `Diskusjon:<slug>`. */
export const talkSlug = (mainSlug: string) => `${PREFIX.talk}${mainSlug}`;

/** The page a discussion belongs to, from the discussion's slug. */
export const mainOfTalk = (slug: string) => (isTalkSlug(slug) ? slug.slice(PREFIX.talk.length) : null);

/** A name compared the way the old wiki compared titles: spaces or underscores, any case. */
export function nameKey(value: string): string {
  return decodedTitle(value).replaceAll("_", " ").replace(/\s+/g, " ").trim().toLocaleLowerCase("nb-NO");
}

/** A user name compared the way the old wiki compared them: spaces or underscores, any case for the first letter only ("WiggoE" and "Wiggoe" are two people). */
export function userKey(value: string): string {
  const name = decodedTitle(value).replaceAll("_", " ").replace(/\s+/g, " ").trim();
  return name.charAt(0).toLocaleUpperCase("nb-NO") + name.slice(1);
}

/** `/wiki/<slug>` with the namespace colon left readable; everything else, "/" included, stays encoded. */
export function wikiHref(slug: string): string {
  return `/wiki/${encodeURIComponent(slug).replace(/%3A/gi, ":")}`;
}


/** The legacy MediaWiki fragment encoding, e.g. Kj.C3.B8rerute. */
export function escapedAnchor(value: string) {
  return encodeURIComponent(value)
    .replaceAll("%3A", ":")
    .replace(/[!'()*~]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase())
    .replaceAll("%", ".");
}
