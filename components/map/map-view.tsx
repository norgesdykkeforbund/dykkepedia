"use client";

import { accountsEnabled } from "@/lib/accounts/enabled";
import { AccountLink } from "@/components/accounts/account-link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { LocateFixed, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { EntrySummary } from "@/lib/content/types";
import { activeFilterCount, filtersFromParams, matchesFilters } from "@/lib/filters";
import { haversineKm } from "@/lib/geo";
import { COUNTY_ORDER } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { EntryMeta } from "@/components/entry-meta";
import { EntryPreview } from "@/components/entry-preview";
import Link, { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { DetailedFilters, KindChips } from "@/components/filter-controls";
import { KindBadge } from "@/components/ui";
import { useUrlFilters } from "@/components/use-url-filters";
import { MAP_FOCUS_EVENT, heatGradient, heatTicks, type Bounds, type MapFocus, type MapView as View, readStoredView } from "@/components/map/layers";
import { HeatmapPeriod } from "./heatmap-period";
import { usePopularity } from "./use-popularity";
import { MapBoundary } from "@/components/map/map-boundary";

const ExploreMap = dynamic(() => import("@/components/map/explore-map").then((mod) => mod.ExploreMap), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-muted-foreground">Laster kart …</div>,
});

const NORWAY: View = { center: [64.6, 13.5], zoom: 5 };

export function MapView({ entries }: { entries: EntrySummary[] }) {
  const { filters, setFilters, setParam, params } = useUrlFilters();
  const router = useRouter();
  const popularity = usePopularity(params);
  // A place named by a link (?sted=) keeps its card open, at the corner. Hovering (mouse) or tapping (finger) a place
  // shows its card beside its marker instead (across the bottom on phones). A tap is not put in the address: going
  // back from the page should bring the map back as it was, not centred on the place.
  const linked = params.get("sted");
  const [hovered, setHovered] = useState<string | null>(null);
  const [tapped, setTapped] = useState<string | null>(null);
  const active = hovered ?? tapped;
  const selected = active ?? linked;
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [userPosition, setUserPosition] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [focus, setFocus] = useState<{ lat: number; lon: number; zoom: number; key: number; exact?: boolean } | null>(null);

  const bySlug = useMemo(() => new Map(entries.map((entry) => [entry.slug, entry])), [entries]);
  const filtered = useMemo(() => entries.filter((entry) => matchesFilters(entry, filters)), [entries, filters]);
  const onMap = useMemo(() => new Set(filtered.map((entry) => entry.slug)), [filtered]);
  // A hovered or tapped card belongs to its marker: it goes when a filter hides the marker.
  const activeEntry = active && onMap.has(active) ? (bySlug.get(active) ?? null) : null;
  const pinnedEntry = !activeEntry && linked ? (bySlug.get(linked) ?? null) : null;

  // A hovered card goes the moment the pointer leaves its marker or list row (owner, 2026-12-05); clicking the
  // marker opens the page, so the card needn't be reachable with the mouse.
  const hover = useCallback((slug: string | null) => setHovered(slug), []);
  const unhover = useCallback(() => setHovered(null), []);

  const [initialView] = useState<View>(() => {
    if (typeof window === "undefined") return NORWAY;
    const entry = linked ? entries.find((candidate) => candidate.slug === linked) : null;
    if (entry?.lat != null && entry.lon != null) return { center: [entry.lat, entry.lon], zoom: 12 };
    return readStoredView() ?? (window.innerWidth < 640 ? { center: [64.6, 13.5], zoom: 4 } : NORWAY);
  });

  const counties = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) if (entry.region.county) counts.set(entry.region.county, (counts.get(entry.region.county) ?? 0) + 1);
    return COUNTY_ORDER.filter((name) => counts.has(name)).map((name) => ({ name, count: counts.get(name)! }));
  }, [entries]);

  const views = popularity.counts;
  const inView = useMemo(() => {
    if (!bounds) return [];
    const centerLat = (bounds.north + bounds.south) / 2;
    const centerLon = (bounds.east + bounds.west) / 2;
    return filtered
      .filter((entry) => entry.lat! >= bounds.south && entry.lat! <= bounds.north && entry.lon! >= bounds.west && entry.lon! <= bounds.east)
      .map((entry) => ({ entry, km: haversineKm(centerLat, centerLon, entry.lat!, entry.lon!) }))
      .sort((a, b) => (views?.get(b.entry.slug) ?? 0) - (views?.get(a.entry.slug) ?? 0) || a.km - b.km)
      .slice(0, 120)
      .map(({ entry }) => entry);
  }, [filtered, bounds, views]);

  const open = useCallback((slug: string) => router.push(`/wiki/${encodeURIComponent(slug)}`), [router]);
  const dismiss = useCallback(() => {
    unhover();
    setTapped(null);
    setParam("sted", null);
  }, [unhover, setParam]);
  const distanceTo = (entry: EntrySummary) =>
    userPosition && entry.lat !== null && entry.lon !== null ? haversineKm(userPosition[0], userPosition[1], entry.lat, entry.lon) : null;

  // The search in the site header moves the map. Jumping clears the text
  // filter, so every place around the target shows, and a tapped card, so the
  // place searched for gets its card.
  useEffect(() => {
    const onFocus = (event: Event) => {
      const { lat, lon, zoom, slug } = (event as CustomEvent<MapFocus>).detail;
      setTapped(null);
      setFilters({ ...filtersFromParams(new URLSearchParams(window.location.search)), q: "" }, slug ? { sted: slug } : {});
      setFocus({ lat, lon, zoom, key: Date.now(), exact: true });
    };
    window.addEventListener(MAP_FOCUS_EVENT, onFocus);
    return () => window.removeEventListener(MAP_FOCUS_EVENT, onFocus);
  }, [setFilters]);

  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point: [number, number] = [position.coords.latitude, position.coords.longitude];
        setUserPosition(point);
        setFocus({ lat: point[0], lon: point[1], zoom: 10, key: Date.now() });
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setSheetOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  const filterCount = activeFilterCount({ ...filters, q: "", kinds: [] });

  return (
    <div className="relative flex h-[calc(100dvh-var(--header-h))] min-h-[480px] overflow-clip">
      {/* Desktop side panel */}
      <aside className="hidden w-[400px] shrink-0 flex-col border-r border-border bg-background lg:flex" aria-label="Filtre og treff">
        <div className="space-y-3 border-b border-border p-4">
          <KindChips filters={filters} onChange={setFilters} className="gap-1.5 [&>button]:px-2.5" />
          <details className="group" open={filterCount > 0}>
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-foreground">
              <SlidersHorizontal className="size-4" aria-hidden />
              Flere filtre
              {filterCount > 0 ? <span className="rounded-full bg-ink px-1.5 text-xs text-white">{filterCount}</span> : null}
            </summary>
            <div className="pt-3">
              <DetailedFilters filters={filters} onChange={setFilters} counties={counties} />
            </div>
          </details>
        </div>
        <div className="flex items-baseline justify-between px-4 pb-2 pt-3">
          <h2 className="text-sm font-semibold">{views ? "Mest vist i kartutsnittet" : "I kartutsnittet"}</h2>
          <span className="text-xs text-muted-foreground tabular">
            {inView.length === 120 ? "120+" : inView.length} av {filtered.length} treff
          </span>
        </div>
        {/* relative: the items' screen-reader labels are absolutely placed, and only clipped by the list if it is
            their containing block; otherwise they made the whole page thousands of pixels tall. */}
        <ul className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
          {inView.map((entry) => (
            <li key={entry.slug}>
              <HoverPrefetchLink
                href={`/wiki/${encodeURIComponent(entry.slug)}`}
                onMouseEnter={() => hover(entry.slug)}
                onMouseLeave={unhover}
                onFocus={() => hover(entry.slug)}
                onBlur={unhover}
                className={cn("block w-full rounded-lg px-2 py-2 text-left no-underline transition-colors hover:bg-muted", entry.slug === selected && "bg-muted")}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-ink">{entry.title}</span>
                  <KindBadge kind={entry.kind} className="shrink-0" />
                </span>
                {views?.has(entry.slug) && <span className="block text-xs font-semibold text-link">{popularity.label(entry.slug)}</span>}
                <span className="block truncate text-xs text-muted-foreground">
                  {[entry.region.municipality, entry.region.county].filter(Boolean).join(", ")}
                </span>
                <EntryMeta entry={entry} className="mt-1 text-xs" showTravel={false} />
              </HoverPrefetchLink>
            </li>
          ))}
          {bounds && inView.length === 0 ? <li className="px-2 py-6 text-sm text-muted-foreground">Ingen treff i kartutsnittet.</li> : null}
        </ul>
        {accountsEnabled && <div className="border-t border-border px-4 py-2"><AccountLink /></div>}
      </aside>

      <div className="relative min-w-0 flex-1">
        <MapBoundary
          note={
            <Link href="/oversikt" className="font-semibold text-link underline underline-offset-2">
              Se alle stedene i Oversikt
            </Link>
          }
        >
          <ExploreMap
            entries={filtered}
            heatmapCounty={views && !linked ? filters.county : null}
            views={views}
            selected={selected}
            cardFor={activeEntry?.slug ?? null}
            card={
              activeEntry ? (
                <EntryPreview
                  entry={activeEntry}
                  popularity={popularity.label(activeEntry.slug)}
                  distanceKm={distanceTo(activeEntry)}
                  onClose={hovered ? undefined : () => setTapped(null)}
                  // A hovered card goes when the pointer leaves, so it is never clicked: it lets the pointer through to
                  // the map, where it may cover the hovered name (components/map/explore-map.tsx).
                  className={cn("min-h-0", !hovered && "pointer-events-auto")}
                />
              ) : null
            }
            onHover={hover}
            onTap={setTapped}
            onOpen={open}
            onDismiss={dismiss}
            onBoundsChange={setBounds}
            initialView={initialView}
            focus={focus}
            userPosition={userPosition}
          />
        </MapBoundary>

        {/* Mobile chips and filters (the search is in the site header) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex items-start gap-2 p-3 lg:hidden">
          <KindChips filters={filters} onChange={setFilters} className="pointer-events-auto min-w-0 flex-1 flex-wrap overflow-visible [&>button]:shadow-sm max-[460px]:gap-1 max-[460px]:[&>button]:gap-1 max-[460px]:[&>button]:px-1.5 max-[460px]:[&>button]:text-xs max-[460px]:[&>button>span]:size-1.5 max-[375px]:grid max-[375px]:grid-cols-2" />
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="pointer-events-auto relative grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card shadow-float"
            aria-label="Filtre"
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            {filterCount > 0 ? <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ink text-[11px] font-bold text-white">{filterCount}</span> : null}
          </button>
        </div>

        {accountsEnabled && popularity.admin && (
          <div className="absolute left-3 top-28 z-[500] max-h-[calc(100%-8rem)] max-w-[calc(100%-5rem)] overflow-auto rounded-xl border border-border bg-card p-3 text-xs shadow-panel lg:top-3">
            <button type="button" aria-pressed={popularity.enabled}
              className="flex items-center gap-2 font-semibold text-ink"
              onClick={() => setParam("trafikk", popularity.enabled ? null : "1")}>
              <span aria-hidden className={cn("flex w-8 rounded-full p-0.5", popularity.enabled ? "justify-end bg-blue-600" : "bg-slate-400")}>
                <span className="size-3.5 rounded-full bg-white" />
              </span>
              Varmekart
            </button>
            {popularity.enabled && <HeatmapPeriod range={popularity.range}
              onChange={({ from, to }) => setFilters(filters, { fra: from, til: to })} />}
            {popularity.enabled && <div role="status" className="mt-2">
              {views ? <>
                <a className="text-link underline" href={params.has("fra") ? `/moderering/trafikk?fra=${params.get("fra")}&til=${params.get("til")}` : "/moderering/trafikk"}>
                  Sidevisninger · {popularity.period}
                </a>
                {filtered.some(entry => views.get(entry.slug)) ?
                  <div className="mt-2">
                    <p className="mb-1 font-medium">Vektede sidevisninger</p>
                    <div className="mx-3 min-w-40">
                      <div aria-hidden className="h-2.5 rounded-full border border-black/10" style={{ backgroundImage: heatGradient }} />
                      <div className="mt-1 flex justify-between tabular-nums">
                        {heatTicks.map((n, i) => <span key={n} className="flex w-0 justify-center">
                          {n}{i === heatTicks.length - 1 && "+"}
                        </span>)}
                      </div>
                    </div>
                    <p className="mt-1 max-w-52 text-muted-foreground">Steder i nærheten bidrar til fargen. Bidraget avtar med avstanden.</p>
                  </div>
                  : <p>Ingen visninger for utvalget.</p>}
              </> : popularity.failed ? "Kunne ikke hente sidevisninger." : "Henter sidevisninger …"}
            </div>}
          </div>
        )}

        {/* Map tools */}
        <div className="absolute right-3 top-16 z-[500] flex flex-col items-end gap-2 lg:top-3">
          <button
            type="button"
            onClick={locate}
            className="grid size-10 place-items-center rounded-lg border border-border bg-card shadow-panel"
            aria-label="Vis min posisjon"
            title="Vis min posisjon"
          >
            <LocateFixed className={cn("size-5", locating && "animate-pulse text-accent")} aria-hidden />
          </button>
        </div>

        <span className="absolute bottom-3 left-1/2 z-[400] -translate-x-1/2 rounded-full bg-card/95 px-3 py-1 text-xs font-semibold shadow-panel tabular lg:hidden">
          {filtered.length} treff
        </span>

        {pinnedEntry ? (
          <EntryPreview
            entry={pinnedEntry}
            popularity={popularity.label(pinnedEntry.slug)}
            distanceKm={distanceTo(pinnedEntry)}
            onClose={() => setParam("sted", null)}
            className="absolute inset-x-2 bottom-2 z-[600] max-h-[60%] sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-[360px] sm:max-h-[calc(100%-2rem)]"
          />
        ) : null}
      </div>

      {sheetOpen ? (
        <div className="fixed inset-0 z-[1100] lg:hidden" role="dialog" aria-modal="true" aria-label="Filtre">
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Lukk filtre" onClick={() => setSheetOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-background p-5 shadow-float">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Filtre</h2>
              <button type="button" onClick={() => setSheetOpen(false)} className="grid size-9 place-items-center rounded-full hover:bg-muted" aria-label="Lukk">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <DetailedFilters filters={filters} onChange={setFilters} counties={counties} showKinds />
            <button type="button" onClick={() => setSheetOpen(false)} className="mt-6 h-11 w-full rounded-xl bg-primary font-semibold text-primary-foreground">
              Vis {filtered.length} treff
            </button>
            {accountsEnabled && <div className="mt-4 text-center"><AccountLink /></div>}
          </div>
        </div>
      ) : null}
    </div>
  );
}
