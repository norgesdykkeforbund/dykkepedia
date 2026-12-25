/**
 * Clubs whose own pages are in Dykkepedia, at /klubb/<path>, in tabs
 * (docs/sub-bsi.md). A proof of concept with SUB-BSI (owner, 2026-12-06).
 *
 * - The tabs are the level-2 headings of one article per language, edited
 *   like any page: by anyone in Norway (`proxy.ts`), with history and revert.
 * - The club's page in Dykkepedia gives the contact facts, and its position
 *   the dive sites nearby.
 * - The club's public Google Calendar gives the calendar.
 *
 * The English article is kept out of the Norwegian lists and searches; both
 * articles are kept out of /oversikt and the title search, since they are
 * read here.
 *
 * A club's own addresses (`hosts`, and `<path>.<any domain>`) are served the
 * same pages as a site of the club's own, without Dykkepedia's header
 * (app/(klubbside), owner 2026-12-06): `next.config.ts` rewrites them with
 * `clubSiteRewrites`. The club's domain is connected by adding it to the
 * Vercel project; its DNS is the club's.
 *
 * This file is read by next.config.ts too: no imports.
 */

export type ClubLanguage = "nb" | "en";

export type ClubSite = {
  /** The address: /klubb/<path>. */
  path: string;
  /** The club's page in Dykkepedia (a club). */
  club: string;
  /** The club's full name, under its short one. */
  name: Record<ClubLanguage, string>;
  /** The articles whose level-2 headings are the tabs. */
  pages: Record<ClubLanguage, string>;
  /** The club's public Google Calendar: its iCal feed, and the page to see or add it. */
  calendar: { ics: string; page: string } | null;
  /** Host names that are served the club's own site, besides `<path>.<any domain>`; lower case, no port. */
  hosts: string[];
};

const SUB_BSI_CALENDAR = "di48qitadnlp38g9b554oqdva0@group.calendar.google.com";

export const CLUB_SITES: readonly ClubSite[] = [
  {
    path: "SUB-BSI",
    club: "SUB-BSI",
    name: { nb: "Studentenes Undervannsklubb i Bergen", en: "The Students' Underwater Club in Bergen" },
    pages: { nb: "SUB-BSI_klubbsider", en: "SUB-BSI_club_pages" },
    calendar: {
      ics: `https://calendar.google.com/calendar/ical/${encodeURIComponent(SUB_BSI_CALENDAR)}/public/basic.ics`,
      page: `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(SUB_BSI_CALENDAR)}&ctz=Europe%2FOslo`,
    },
    // Served once the domain is added to the Vercel project and the club points its DNS there (docs/sub-bsi.md).
    hosts: ["sub-bsi.no", "www.sub-bsi.no"],
  },
];

/**
 * Dykkepedia's own address. A club's own site is on another host, so its links to Dykkepedia (editing, history,
 * dive sites) are absolute. `DYKKEPEDIA_ORIGIN` sets it; the default is the address in use (README).
 */
export const DYKKEPEDIA_ORIGIN = process.env.DYKKEPEDIA_ORIGIN ?? (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://scuba-smoky.vercel.app");

/**
 * The canonical public address, independent of environment: build-time code
 * (next.config.ts headers and rewrites) cannot read the runtime origin env,
 * so it uses this. Kept in this import-free file because next.config.ts
 * reads it directly (lib/publication.ts re-exports it).
 */
export const canonicalOrigin = "https://dykkepedia.com";

export const clubSite = (path: string): ClubSite | null => CLUB_SITES.find((site) => site.path.toLowerCase() === path.toLowerCase()) ?? null;

/** The club site whose tabs a page holds, if any. */
export const clubSiteOfPage = (slug: string): ClubSite | null => CLUB_SITES.find((site) => site.pages.nb === slug || site.pages.en === slug) ?? null;

/** The club site of a club's own Dykkepedia page, if it has one. */
export const clubSiteOfClub = (slug: string): ClubSite | null => CLUB_SITES.find((site) => site.club === slug) ?? null;

/** A page in English: kept out of the Norwegian full-text search. */
export const isEnglishClubPage = (slug: string): boolean => CLUB_SITES.some((site) => site.pages.en === slug);

/** A tab's address below the site's own: "", "/kurs", "/en", "/en/courses". The first tab of a language has none of its own. */
const tabPath = (language: ClubLanguage, tab: string | null): string => `${language === "en" ? "/en" : ""}${tab ? `/${tab}` : ""}`;

/** The address of a club site's tab in Dykkepedia. */
export function clubHref(site: ClubSite, language: ClubLanguage, tab: string | null = null): string {
  return `/klubb/${site.path}${tabPath(language, tab)}`;
}

/** The address of a tab on the club's own site, on its own host. */
export const ownSiteHref = (language: ClubLanguage, tab: string | null = null): string => tabPath(language, tab) || "/";

/** Where the club's own site is rendered: reached only through `clubSiteRewrites`; Dykkepedia's host sends it to /klubb. */
export const OWN_SITE_ROUTE = "/klubbside";

/**
 * The host's front page is rewritten to this tab, which no heading gives (`tabSlug`), so the route can tell it
 * apart: for a rewritten `/`, `next start` (16.2) gives the route the whole rewritten path as its tab (the route's
 * `addressOf`).
 */
export const OWN_SITE_FRONT = "_";

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The host condition of a club's own site: its `hosts`, or a host whose first label is the club's path
 * (sub-bsi.localhost, sub-bsi.example.no). Next compares it, anchored, with the host in lower case without its port.
 */
export const clubHostPattern = (site: ClubSite): string => `(?:${[...site.hosts.map(escapeRegex), `${escapeRegex(site.path.toLowerCase())}\\..+`].join("|")})`;

/**
 * Paths that stay what they are on a club's host: Next's files, the API, pictures and files with an extension
 * (robots.txt, the icons). Everything else is a page of the club's site.
 */
const OWN_PAGE = "/:path((?!_next/|api/|media/|bilder/|vendor/|logo/|glyphs/)[^.]+)";

/** For next.config.ts: rewrite a club's hosts to its own site, before Dykkepedia's pages are matched. */
export function clubSiteRewrites() {
  return CLUB_SITES.flatMap((site) => {
    const has = [{ type: "host" as const, value: clubHostPattern(site) }];
    const destination = `${OWN_SITE_ROUTE}/${encodeURIComponent(site.path)}`;
    return [
      { source: "/", has, destination: `${destination}/${OWN_SITE_FRONT}` },
      { source: OWN_PAGE, has, destination: `${destination}/:path` },
    ];
  });
}
