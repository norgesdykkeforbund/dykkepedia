"use client";

import { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { MessagesSquare, SlidersHorizontal, ThumbsUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ArticleSummary, DiscussionSummary, EntryKind, EntrySummary, PageKind } from "@/lib/content/types";
import { type Filters, OVERVIEW_TABS, type OverviewTab, type SortKey, activeFilterCount, filtersFromParams, matchesFilters, sortEntries, tabForKind } from "@/lib/filters";
import { formatDate } from "@/lib/format";
import { formatDistanceKm, haversineKm } from "@/lib/geo";
import { imageSource } from "@/lib/media-url";
import { ARTICLE_THEMES, COUNTY_ORDER, TAG_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { wikiHref } from "@/lib/wiki-namespaces";
import { EntryMeta } from "@/components/entry-meta";
import { DetailedFilters, KindChips, SearchField } from "@/components/filter-controls";
import { MediaImage } from "@/components/media-image";
import { KindBadge, KindIcon, TagBadge } from "@/components/ui";
import { useUrlFilters } from "@/components/use-url-filters";

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: "fylke", label: "Fylke" },
  { value: "navn", label: "Navn" },
  { value: "avstand", label: "Nærmest meg" },
  { value: "kjoretid", label: "Kjøretid fra nærmeste by" },
  { value: "anbefalt", label: "Mest anbefalt" },
];

type Votes = Record<string, { up: number; down: number }>;

const WARNING_TAGS = ["diving_banned", "not_diveable", "not_found", "closed"] as const;
const UNKNOWN_COUNTY = "Ukjent fylke";

function normalize(value: string) {
  return value.toLocaleLowerCase("nb-NO").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/**
 * Filters for one tab: its kinds, narrowed by any kinds the visitor picked.
 * Certification and access say nothing about clubs and shops, so they are
 * ignored there rather than emptying the list.
 */
function tabFilters(filters: Filters, kinds: EntryKind[]): Filters {
  const picked = filters.kinds.filter((kind) => kinds.includes(kind));
  const businesses = kinds.every((kind) => kind === "club" || kind === "shop");
  return { ...filters, kinds: picked.length > 0 ? picked : kinds, ...(businesses ? { level: null, access: null } : {}) };
}

function matchesArticle(article: ArticleSummary, filters: Filters) {
  if (filters.category) {
    const wanted = normalize(filters.category);
    if (!article.categories.some((category) => normalize(category) === wanted)) return false;
  }
  if (filters.q) {
    const haystack = normalize(`${article.title} ${article.excerpt ?? ""} ${article.categories.join(" ")}`);
    if (!normalize(filters.q).split(/\s+/).every((word) => haystack.includes(word))) return false;
  }
  return true;
}

type Url = Omit<ReturnType<typeof useUrlFilters>, "params"> & { params: Pick<URLSearchParams, "get"> };
type Props = { entries: EntrySummary[]; articles: ArticleSummary[]; discussions: DiscussionSummary[] };

function matchesDiscussion(discussion: DiscussionSummary, q: string) {
  if (!q) return true;
  const haystack = normalize(`${discussion.title} ${discussion.excerpt ?? ""}`);
  return normalize(q).split(/\s+/).every((word) => haystack.includes(word));
}

export function OverviewView(props: Props) {
  return <Overview {...props} url={useUrlFilters()} />;
}

const NO_PARAMS = new URLSearchParams();
const DEFAULT_URL: Url = { filters: filtersFromParams(NO_PARAMS), setFilters: () => undefined, setParam: () => undefined, params: NO_PARAMS };

/**
 * The list as it is without parameters, rendered into the page's HTML so it
 * shows before scripts have run. The page has to wait for scripts to read the
 * address (useSearchParams), so this is the Suspense fallback; the
 * interactive view replaces it on load.
 */
export function OverviewDefault(props: Props) {
  return (
    <div data-overview-default>
      <script dangerouslySetInnerHTML={{ __html: WAIT_SCRIPT }} />
      <Overview {...props} url={DEFAULT_URL} />
    </div>
  );
}

/** Parameters that change what the list shows: the filters (lib/filters.ts), the tab and the order. */
const VIEW_PARAMS = ["q", "type", "niva", "adkomst", "fylke", "merke", "kategori", "vis", "sort"];

/**
 * Runs as the HTML is read, before the list is painted. A filtered address
 * would otherwise show the unfiltered list until scripts take over; with one,
 * the list is hidden behind «Henter utvalget …» (app/globals.css), for at most
 * 8 s in case scripts never start. It marks the fallback's own wrapper, not
 * <html>, which React hydrates; the fallback is never hydrated (the client
 * renders the view in its place), so React never sees the script or the mark.
 */
const WAIT_SCRIPT = `if(/[?&](${VIEW_PARAMS.join("|")})=[^&]/.test(location.search)){var d=document.currentScript.parentElement;d.setAttribute("data-overview-wait","");setTimeout(function(){d.removeAttribute("data-overview-wait")},8000)}`;

function Overview({ entries, articles, discussions, url }: Props & { url: Url }) {
  const { filters, setFilters, setParam, params } = url;
  const sortParam = params.get("sort");
  const sort: SortKey = SORTS.some((item) => item.value === sortParam) ? (sortParam as SortKey) : "fylke";
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [votes, setVotes] = useState<Votes>({});

  // Votes change all the time, so they are fetched rather than built into the page.
  useEffect(() => {
    let live = true;
    fetch("/api/stemmer")
      .then((response) => (response.ok ? (response.json() as Promise<Votes>) : {}))
      .then((data) => live && setVotes(data))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const scores = useMemo(() => Object.fromEntries(Object.entries(votes).map(([slug, count]) => [slug, count.up - count.down])), [votes]);

  const counts = useMemo(() => {
    const result = {} as Record<OverviewTab, number>;
    for (const tab of OVERVIEW_TABS) {
      result[tab.id] =
        tab.id === "kunnskap"
          ? articles.filter((article) => matchesArticle(article, filters)).length
          : tab.id === "diskusjoner"
            ? discussions.filter((discussion) => matchesDiscussion(discussion, filters.q)).length
            : entries.filter((entry) => matchesFilters(entry, tabFilters(filters, tab.kinds))).length;
    }
    return result;
  }, [entries, articles, discussions, filters]);

  // Without ?vis=, open the tab the link was most likely about.
  const visParam = params.get("vis");
  const tab: OverviewTab = OVERVIEW_TABS.some((item) => item.id === visParam)
    ? (visParam as OverviewTab)
    : filters.kinds.length > 0
      ? tabForKind(filters.kinds[0])
      : (OVERVIEW_TABS.find((item) => counts[item.id] > 0)?.id ?? "steder");
  const tabDef = OVERVIEW_TABS.find((item) => item.id === tab)!;

  // On narrow phones the tab row scrolls; keep the open tab in view. Sideways only: scrollIntoView would also scroll the
  // page up to the row, undoing the place back and forward return to (components/page-scroll.tsx).
  const tabRow = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = tabRow.current;
    const open = row?.querySelector("[aria-current=page]")?.getBoundingClientRect();
    if (!row || !open) return;
    const { left, right } = row.getBoundingClientRect();
    if (open.left < left) row.scrollLeft -= left - open.left;
    else if (open.right > right) row.scrollLeft += open.right - right;
  }, [tab]);

  useEffect(() => {
    if (sort !== "avstand" || position) return;
    if (!("geolocation" in navigator)) {
      setLocationError("Nettleseren din kan ikke dele posisjon.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (result) => {
        setLocationError(null);
        setPosition([result.coords.latitude, result.coords.longitude]);
      },
      () => setLocationError("Fikk ikke tilgang til posisjonen din, så listen er sortert etter navn."),
      { timeout: 10000, maximumAge: 600000 }
    );
  }, [sort, position]);

  const tabEntries = useMemo(() => entries.filter((entry) => tabDef.kinds.includes(entry.kind)), [entries, tabDef]);
  const counties = useMemo(() => {
    const countByCounty = new Map<string, number>();
    for (const entry of tabEntries) if (entry.region.county) countByCounty.set(entry.region.county, (countByCounty.get(entry.region.county) ?? 0) + 1);
    return COUNTY_ORDER.filter((name) => countByCounty.has(name)).map((name) => ({ name, count: countByCounty.get(name)! }));
  }, [tabEntries]);

  const results = useMemo(() => {
    const matching = tabEntries.filter((entry) => matchesFilters(entry, tabFilters(filters, tabDef.kinds)));
    return sortEntries(matching, sort, position, scores);
  }, [tabEntries, filters, tabDef, sort, position, scores]);

  const groups = useMemo(() => {
    if (sort !== "fylke") return [{ name: null as string | null, entries: results }];
    const byCounty = new Map<string, EntrySummary[]>();
    for (const entry of results) {
      const county = entry.region.county ?? UNKNOWN_COUNTY;
      byCounty.set(county, [...(byCounty.get(county) ?? []), entry]);
    }
    return [...COUNTY_ORDER, UNKNOWN_COUNTY].filter((name) => byCounty.has(name)).map((name) => ({ name: name as string | null, entries: byCounty.get(name)! }));
  }, [results, sort]);

  const filterCount = activeFilterCount({ ...tabFilters(filters, tabDef.kinds), q: "", kinds: [] });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6">
      <header>
        <h1 className="font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">Oversikt</h1>
      </header>
      {url === DEFAULT_URL ? (
        <p data-overview-wait-note className="mt-6 text-muted-foreground" role="status">
          Henter utvalget …
        </p>
      ) : null}

      <nav ref={tabRow} aria-label="Visning" className="no-scrollbar -mx-4 mt-6 flex gap-0.5 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:gap-1 sm:px-0">
        {OVERVIEW_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={item.id === tab ? "page" : undefined}
            onClick={() => setParam("vis", item.id)}
            className={cn(
              "-mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-2.5 text-sm font-semibold transition-colors sm:px-3",
              item.id === tab ? "border-accent text-ink" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            <span className="sm:hidden">{item.short}</span>
            <span className="hidden sm:inline">{item.label}</span>
            <span className={cn("hidden rounded-full px-1.5 text-xs tabular sm:inline", item.id === tab ? "bg-ink text-white" : "bg-muted text-muted-foreground")}>{counts[item.id]}</span>
          </button>
        ))}
      </nav>

      {tab === "kunnskap" ? (
        <Articles articles={articles} filters={filters} onChange={setFilters} />
      ) : tab === "diskusjoner" ? (
        <Discussions discussions={discussions} filters={filters} onChange={setFilters} />
      ) : (
        <div className="mt-6 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
          <aside className="space-y-4 lg:sticky lg:top-[calc(var(--sticky-top)+1.5rem)] lg:self-start">
            <SearchField value={filters.q} onChange={(q) => setFilters({ ...filters, q })} placeholder={tab === "klubber" ? "Søk etter klubb, butikk, sted …" : undefined} />
            {tab === "klubber" ? <KindChips filters={filters} onChange={setFilters} kinds={["club", "shop"]} /> : null}
            <details className="group rounded-xl border border-border bg-card lg:hidden">
              <summary className="flex h-11 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold">
                <SlidersHorizontal className="size-4" aria-hidden />
                Filtre
                {filterCount > 0 ? <span className="rounded-full bg-ink px-1.5 text-xs text-white">{filterCount}</span> : null}
              </summary>
              <div className="border-t border-border p-4">
                <DetailedFilters filters={filters} onChange={setFilters} counties={counties} businesses={tab === "klubber"} />
              </div>
            </details>
            <div className="hidden lg:block">
              <DetailedFilters filters={filters} onChange={setFilters} counties={counties} businesses={tab === "klubber"} />
            </div>
          </aside>

          <section aria-label="Resultater" className="mt-6 min-w-0 lg:mt-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                <strong className="font-semibold text-ink tabular">{results.length}</strong> treff
              </p>
              <label className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Sorter</span>
                <select value={sort} onChange={(event) => setParam("sort", event.target.value === "fylke" ? null : event.target.value)} className="h-9 rounded-lg border border-border bg-card px-2 text-sm font-semibold">
                  {SORTS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {sort === "avstand" && locationError ? <p className="mt-2 text-sm text-warn-ink">{locationError}</p> : null}

            {results.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Ingen treff. Prøv å fjerne et filter.</div>
            ) : (
              <div className="mt-4 space-y-8">
                {groups.map((group) => (
                  <section key={group.name ?? "alle"} aria-label={group.name ?? undefined} className="[content-visibility:auto] [contain-intrinsic-size:auto_600px]">
                    {group.name ? (
                      <h2 className="sticky top-[var(--sticky-top)] z-10 -mx-2 flex items-baseline gap-2 bg-background/95 px-2 py-2 font-display text-xl font-bold text-ink backdrop-blur">
                        {group.name}
                        <span className="text-sm font-normal text-muted-foreground tabular">{group.entries.length}</span>
                      </h2>
                    ) : null}
                    <ul className="mt-1 grid gap-x-6 xl:grid-cols-2">
                      {group.entries.map((entry) => (
                        <EntryRow key={entry.slug} entry={entry} position={sort === "avstand" ? position : null} recommended={votes[entry.slug]?.up ?? 0} />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function EntryRow({ entry, position, recommended }: { entry: EntrySummary; position: [number, number] | null; recommended: number }) {
  const source = entry.image ? imageSource(entry.image, "liten") : null;
  const place = entry.region.municipality ?? entry.region.county;
  const distance = position && entry.lat !== null && entry.lon !== null ? haversineKm(position[0], position[1], entry.lat, entry.lon) : null;
  const warnings = entry.tags.filter((tag) => (WARNING_TAGS as readonly string[]).includes(tag));
  const isBusiness = entry.kind === "club" || entry.kind === "shop";
  const gases = isBusiness ? (["gas", "nitrox", "trimix_gas"] as const).filter((tag) => entry.tags.includes(tag)) : [];
  const updated = formatDate(entry.updatedAt);

  return (
    <li className="border-b border-border/70">
      <HoverPrefetchLink href={`/wiki/${encodeURIComponent(entry.slug)}`} className="group -mx-2 flex gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-card">
        <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
          {source ? <MediaImage src={source.src} unoptimized={source.unoptimized} alt="" width={64} height={64} className="size-full object-cover" /> : <KindIcon kind={entry.kind} className="absolute inset-0 m-auto" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline justify-between gap-3">
            <span className="truncate font-semibold text-ink group-hover:underline">{entry.title}</span>
            <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-muted-foreground tabular">
              {recommended > 0 ? (
                <span className="inline-flex items-center gap-1" title={`${recommended} anbefaler`} aria-label={`${recommended} anbefaler`}>
                  <ThumbsUp className="size-3.5" aria-hidden />
                  {recommended}
                </span>
              ) : null}
              {distance !== null ? <span>{formatDistanceKm(distance)}</span> : null}
            </span>
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {isBusiness ? <KindBadge kind={entry.kind} className="mr-2 align-middle" /> : null}
            {place ?? "Ukjent sted"}
          </p>
          {isBusiness ? (
            gases.length > 0 ? (
              <p className="mt-1.5 flex flex-wrap gap-1">
                {gases.map((tag) => (
                  <span key={tag} className="inline-flex h-5 items-center rounded bg-muted px-1.5 text-[11px] font-semibold">
                    {TAG_LABEL[tag]}
                  </span>
                ))}
              </p>
            ) : null
          ) : (
            <EntryMeta entry={entry} className="mt-1.5" />
          )}
          {warnings.length > 0 ? (
            <p className="mt-1.5 flex flex-wrap gap-1">
              {warnings.map((tag) => (
                <TagBadge key={tag} tag={tag} />
              ))}
            </p>
          ) : null}
          {entry.excerpt ? <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-foreground/85">{entry.excerpt}</p> : null}
          {updated ? <p className="mt-1 text-xs text-muted-foreground">Sist oppdatert {updated}</p> : null}
        </div>
      </HoverPrefetchLink>
    </li>
  );
}

function Articles({ articles, filters, onChange }: { articles: ArticleSummary[]; filters: Filters; onChange: (filters: Filters) => void }) {
  const matching = articles.filter((article) => matchesArticle(article, filters));
  const themes = ARTICLE_THEMES.map((theme) => ({ theme, items: matching.filter((article) => article.theme === theme) })).filter((group) => group.items.length > 0);
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <SearchField value={filters.q} onChange={(q) => onChange({ ...filters, q })} placeholder="Søk i artikler …" className="w-full sm:max-w-sm" />
        {filters.category ? (
          <p className="text-sm">
            Kategori: <strong>{filters.category}</strong>{" "}
            <button type="button" className="text-link underline" onClick={() => onChange({ ...filters, category: null })}>
              fjern
            </button>
          </p>
        ) : null}
      </div>
      {themes.length > 0 ? (
        <nav aria-label="Temaer" className="mt-4 flex flex-wrap gap-1.5">
          {themes.map((group) => (
            <a key={group.theme} href={`#${encodeURIComponent(group.theme)}`} className="inline-flex h-8 items-center rounded-full border border-border bg-card px-3 text-[13px] font-semibold hover:bg-muted">
              {group.theme}
              <span className="ml-1.5 text-muted-foreground tabular">{group.items.length}</span>
            </a>
          ))}
        </nav>
      ) : (
        <p className="mt-6 rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Ingen artikler passer søket.</p>
      )}
      <div className="mt-8 space-y-10">
        {themes.map((group) => (
          <section key={group.theme} id={encodeURIComponent(group.theme)} className="scroll-mt-[calc(var(--sticky-top)+1rem)]">
            <h2 className="font-display text-xl font-bold text-ink">{group.theme}</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map((article) => (
                <li key={article.slug}>
                  <HoverPrefetchLink href={`/wiki/${encodeURIComponent(article.slug)}`} className="group flex h-full gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-foreground/30">
                    <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {article.image && imageSource(article.image, "liten") ? (
                        <MediaImage src={imageSource(article.image, "liten")!.src} unoptimized={imageSource(article.image, "liten")!.unoptimized} alt="" width={56} height={56} className="size-full object-cover" />
                      ) : (
                        <KindIcon kind="article" className="absolute inset-0 m-auto" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold leading-snug text-ink group-hover:underline">{article.title}</p>
                      {article.excerpt ? <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{article.excerpt}</p> : null}
                    </div>
                  </HoverPrefetchLink>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** «Diskusjon om …»: the discussed page, by what it is. */
const DISCUSSION_ABOUT: Record<PageKind, string> = {
  dive_site: "Diskusjon om dykkestedet",
  wreck: "Diskusjon om vraket",
  club: "Diskusjon om klubben",
  shop: "Diskusjon om butikken",
  article: "Diskusjon om artikkelen",
};

/** Discussion pages, newest first (getLiveDiscussions), searchable by title and opening text. */
function Discussions({ discussions, filters, onChange }: { discussions: DiscussionSummary[]; filters: Filters; onChange: (filters: Filters) => void }) {
  const matching = discussions.filter((discussion) => matchesDiscussion(discussion, filters.q));
  return (
    <div className="mt-6 max-w-3xl">
      <SearchField value={filters.q} onChange={(q) => onChange({ ...filters, q })} placeholder="Søk i diskusjoner …" className="w-full sm:max-w-sm" />
      {matching.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Ingen diskusjoner passer søket.</p>
      ) : (
        <ul className="mt-4">
          {matching.map((discussion) => {
            const updated = formatDate(discussion.updatedAt);
            return (
              <li key={discussion.slug} className="border-b border-border/70">
                <HoverPrefetchLink href={wikiHref(discussion.slug)} className="group -mx-2 flex gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-card">
                  <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <MessagesSquare className="size-5" aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink group-hover:underline">{discussion.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{discussion.about ? DISCUSSION_ABOUT[discussion.about] : "Diskusjon"}</p>
                    {discussion.excerpt ? <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-foreground/85">{discussion.excerpt}</p> : null}
                    {updated ? <p className="mt-1 text-xs text-muted-foreground">Sist oppdatert {updated}</p> : null}
                  </div>
                </HoverPrefetchLink>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
