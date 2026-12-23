"use client";

import { MapPin, Map as MapIcon, Search, TextSearch, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { KIND_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { KindIcon } from "@/components/ui";
import { useUrlFilters } from "@/components/use-url-filters";
import { showOnMap } from "@/components/map/layers";
import type { PageHit } from "@/app/api/sok/route";
import type { PlaceName } from "@/app/api/steder/route";

/** "text" is the last row: the query in all the pages' text (/sok). */
type Item = { type: "page"; page: PageHit } | { type: "place"; place: PlaceName } | { type: "text" };

const itemKey = (item: Item) => (item.type === "page" ? `p:${item.page.slug}` : item.type === "place" ? `s:${item.place.name}:${item.place.lat}` : "t");

function normalize(value: string) {
  return value.toLocaleLowerCase("nb-NO").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function useFetched<T>(url: string | null): { url: string | null; items: T[] } {
  const [result, setResult] = useState<{ url: string | null; items: T[] }>({ url: null, items: [] });
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(url, { signal: controller.signal })
        .then((response) => (response.ok ? (response.json() as Promise<T[]>) : []))
        .then((items) => setResult({ url, items }))
        .catch(() => undefined);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [url]);
  return result;
}

/**
 * The search in the site header, on every page. It finds pages by name and
 * places by Kartverket's place names. Choosing a page opens it; "Finn i kart"
 * shows it on the map instead; choosing a place name moves the map there.
 * On the map, the text also filters the markers, as the old map search did.
 * The last row searches all the pages' text instead (/sok).
 */
export function SiteSearch({ className }: { className?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const onMap = pathname === "/";
  const { filters, setFilters } = useUrlFilters();
  const [typed, setTyped] = useState("");
  const value = onMap ? filters.q : typed;
  const setValue = (next: string) => (onMap ? setFilters({ ...filters, q: next }) : setTyped(next));

  const listId = useId();
  const [open, setOpen] = useState(false);
  // The highlighted row, by key: rows can arrive above it while it is highlighted.
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const query = value.trim();
  const long = query.length >= 2;
  const pagesUrl = long ? `/api/sok?q=${encodeURIComponent(query)}` : null;
  const placesUrl = long ? `/api/steder?q=${encodeURIComponent(query)}` : null;
  const pages = useFetched<PageHit>(pagesUrl);
  const places = useFetched<PlaceName>(placesUrl);
  /** Both searches have answered for what is typed now. */
  const settled = long && pages.url === pagesUrl && places.url === placesUrl;

  // A new page starts with an empty search.
  useEffect(() => {
    setTyped("");
    setOpen(false);
  }, [pathname]);

  const items = useMemo<Item[]>(() => {
    if (!long) return [];
    const wanted = normalize(query);
    const found = pages.url?.endsWith(encodeURIComponent(query)) ? pages.items : [];
    const named = places.url?.endsWith(encodeURIComponent(query)) ? places.items : [];
    // "Bergen kommune" adds nothing when the town "Bergen" is listed.
    const names = new Set(named.map((place) => normalize(place.name)));
    const towns = named.filter((place) => !(place.type === "Kommune" && names.has(normalize(place.name.replace(/ kommune$/i, ""))))).slice(0, 4);
    const pageItems = found.map((page): Item => ({ type: "page", page }));
    const exact = towns.filter((place) => normalize(place.name) === wanted).map((place): Item => ({ type: "place", place }));
    const rest = towns.filter((place) => normalize(place.name) !== wanted).map((place): Item => ({ type: "place", place }));
    const pageFirst = found.some((page) => normalize(page.title).startsWith(wanted));
    return [...(pageFirst ? [...exact, ...pageItems, ...rest] : [...exact, ...rest, ...pageItems]), { type: "text" }];
  }, [long, query, pages, places]);

  const active = activeKey === null ? -1 : items.findIndex((item) => itemKey(item) === activeKey);
  const setActive = (index: number) => setActiveKey(items[index] ? itemKey(items[index]) : null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => !box.current?.contains(event.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, [open]);

  const finish = () => {
    setOpen(false);
    setActive(-1);
  };

  const openPage = (page: PageHit) => {
    finish();
    router.push(`/wiki/${encodeURIComponent(page.slug)}`);
  };

  const findOnMap = (page: PageHit) => {
    if (page.lat === null || page.lon === null) return;
    finish();
    if (onMap) showOnMap({ lat: page.lat, lon: page.lon, zoom: 13, slug: page.slug });
    else router.push(`/?sted=${encodeURIComponent(page.slug)}`);
  };

  const goToPlace = (place: PlaceName) => {
    finish();
    const zoom = /^(by|kommune|fylke)$/i.test(place.type) ? 11 : /tettsted|bydel/i.test(place.type) ? 12 : 13;
    if (onMap) showOnMap({ lat: place.lat, lon: place.lon, zoom });
    else {
      showOnMap({ lat: place.lat, lon: place.lon, zoom }, { store: true });
      router.push("/");
    }
  };

  const searchText = () => {
    finish();
    router.push(`/sok?q=${encodeURIComponent(query)}`);
  };

  const choose = (item: Item | undefined, onTheMap = false) => {
    if (!item) return;
    if (item.type === "text") searchText();
    else if (item.type === "place") goToPlace(item.place);
    else if (onTheMap) findOnMap(item.page);
    else openPage(item.page);
  };

  const showList = open && items.length > 0;

  return (
    <div ref={box} className={cn("relative", className)}>
      <label className="relative flex h-10 items-center gap-2 rounded-lg border border-transparent bg-card px-3 text-foreground shadow-sm focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        {!value && <span aria-hidden className="pointer-events-none absolute left-9 text-muted-foreground md:hidden">Søk</span>}
        <input
          type="search"
          role="combobox"
          aria-label="Søk etter sted eller side"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          value={value}
          placeholder="Søk etter sted eller side …"
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActive(Math.min(items.length - 1, active + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive(Math.max(-1, active - 1));
            } else if (event.key === "Enter") {
              if (!showList) return;
              // With no row highlighted: the first page or place; the text search once both searches have found none.
              const item = active >= 0 ? items[active] : (items.find((candidate) => candidate.type !== "text") ?? (settled ? items[items.length - 1] : undefined));
              if (!item) return;
              event.preventDefault();
              // Alt+Enter shows a page on the map instead of opening it.
              choose(item, event.altKey);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none focus-visible:outline-none placeholder:text-transparent lg:text-[15px] md:placeholder:text-muted-foreground/80 [&::-webkit-search-cancel-button]:hidden"
        />
        {value ? (
          <button type="button" onClick={() => setValue("")} className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label="Tøm søk">
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </label>
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Forslag"
          className="fixed inset-x-2 top-[var(--header-h)] z-[1100] md:absolute md:inset-x-0 md:top-full mt-1 max-h-[min(70vh,32rem)] overflow-y-auto rounded-xl border border-border bg-card py-1 text-foreground shadow-float"
        >
          {items.map((item, index) =>
            item.type === "text" ? (
              <li
                key="t"
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onPointerEnter={() => setActive(index)}
                className={cn("flex items-center", index > 0 && "border-t border-border", index === active && "bg-muted")}
              >
                {/* Not prefetched: the address changes with every key, and each prefetch of /sok would run the search. */}
                <Link
                  href={`/sok?q=${encodeURIComponent(query)}`}
                  prefetch={false}
                  tabIndex={-1}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={finish}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-sm text-foreground no-underline"
                >
                  <TextSearch className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 truncate">
                    Søk etter «<span className="font-semibold text-ink">{query}</span>» i all tekst
                  </span>
                </Link>
              </li>
            ) : item.type === "page" ? (
              <li
                key={`p:${item.page.slug}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onPointerEnter={() => setActive(index)}
                className={cn("flex items-center gap-1 pr-2", index === active && "bg-muted")}
              >
                <HoverPrefetchLink
                  href={`/wiki/${encodeURIComponent(item.page.slug)}`}
                  tabIndex={-1}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={finish}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-foreground no-underline"
                >
                  <KindIcon kind={item.page.kind} className="size-4 shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">{item.page.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[KIND_LABEL[item.page.kind], item.page.place].filter(Boolean).join(" · ")}</span>
                  </span>
                </HoverPrefetchLink>
                {item.page.lat !== null && item.page.lon !== null ? (
                  <button
                    type="button"
                    tabIndex={-1}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => findOnMap(item.page)}
                    title="Vis i kartet (Alt+Enter)"
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-link hover:bg-card"
                  >
                    <MapIcon className="size-3.5" aria-hidden />
                    Finn i kart
                  </button>
                ) : null}
              </li>
            ) : (
              <li
                key={`s:${item.place.name}:${item.place.lat}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(item)}
                onPointerEnter={() => setActive(index)}
                className={cn("flex cursor-pointer items-center gap-3 px-3 py-2", index === active && "bg-muted")}
              >
                <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{item.place.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[item.place.type, item.place.municipality].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            )
          )}
        </ul>
      ) : null}
    </div>
  );
}
