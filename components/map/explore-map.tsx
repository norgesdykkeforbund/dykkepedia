"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { EntrySummary } from "@/lib/content/types";
import { EMPTY, createMap, labelLayer, markerImageId, pointsToGeoJSON, type GeoJSONSource, type MapLibreMap } from "@/components/map/gl";
import { heatColors, heatIntensity, heatRadius } from "./heat-scale";
import { INK, USER_COLOR, storeView, type Bounds, type MapView } from "@/components/map/layers";
import { AddHereMenu } from "@/components/map/add-here-menu";
import { hoverHit } from "@/components/map/hover-hit";
import { placeBeside } from "@/components/map/place-beside";

type Props = {
  entries: EntrySummary[];
  views?: Map<string, number>;
  heatmapCounty?: string | null;
  /** Drawn large: the hovered or tapped place, or the one a link named. */
  selected: string | null;
  /** The card to keep beside `cardFor`'s marker (on phones: across the bottom of the map). */
  card: ReactNode;
  cardFor: string | null;
  /** The mouse is over a place (its marker or name), or left it (null). */
  onHover: (slug: string | null) => void;
  /** A tap on a place whose card is not open yet. */
  onTap: (slug: string) => void;
  onOpen: (slug: string) => void;
  /** A click on empty map while a card is open: close it. */
  onDismiss: () => void;
  onBoundsChange: (bounds: Bounds) => void;
  initialView: MapView;
  /** Where to fly. `exact` goes to that zoom; otherwise the map never zooms out. */
  focus: { lat: number; lon: number; zoom: number; key: number; exact?: boolean } | null;
  userPosition: [number, number] | null;
};

type Spot = { lat: number; lon: number };

const SYMBOL_LAYOUT = { "icon-allow-overlap": true, "icon-ignore-placement": true } as const;
/** Markers that names keep clear of (`labelLayer` in gl.ts). */
const BLOCKING_LAYOUT = { "icon-allow-overlap": true, "icon-ignore-placement": false, "icon-padding": 0 } as const;

/** Wide enough for the card beside its marker; narrower, it lies across the bottom (the `sm:` classes below). */
const WIDE = "(min-width: 640px)";
/** From the point to the card: clears the large marker (radius 21 px) of the selected place. */
const CARD_GAP = 28;
const MENU_GAP = 12;
const EDGE = 8;
/** A card shortened to fit beside its point is never made shorter than this. */
const MIN_HEIGHT = 140;
/** A click on empty map waits this long before opening the menu, so a double click only zooms. */
const MENU_DELAY_MS = 250;

/**
 * The big map: every entry as a GPU-drawn marker, clustered when zoomed out,
 * with names where there is room. A mouse shows a place's card on hover and
 * opens the page on click; a finger shows the card on the first tap and opens
 * the page on the second (or on the card). A click on empty map offers to add
 * a place there.
 */
export function ExploreMap({ entries, views, heatmapCounty, selected, card, cardFor, onHover, onTap, onOpen, onDismiss, onBoundsChange, initialView, focus, userPosition }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const cardBox = useRef<HTMLDivElement>(null);
  const menuBox = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const [spot, setSpot] = useState<Spot | null>(null);
  /** "mouse", "touch" or "pen": the last pointer seen on the map. */
  const pointer = useRef<string | null>(null);
  // The handlers below are set up once; they read the latest props and state from here.
  const live = useRef({ onHover, onTap, onOpen, onDismiss, onBoundsChange, selected, spot });
  live.current = { onHover, onTap, onOpen, onDismiss, onBoundsChange, selected, spot };
  const settings = useRef({ initialView });

  useEffect(() => {
    const view = settings.current.initialView;
    const map = createMap(container.current!, { center: view.center, zoom: view.zoom });
    mapRef.current = map;
    // For checks in a headless browser (queryRenderedFeatures); not in production builds.
    if (process.env.NODE_ENV === "development") (window as unknown as { __dykkepediaMap?: MapLibreMap }).__dykkepediaMap = map;

    const report = () => {
      const bounds = map.getBounds();
      live.current.onBoundsChange({ south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast() });
      const center = map.getCenter();
      storeView({ center: [center.lat, center.lng], zoom: map.getZoom() });
    };

    map.on("load", () => {
      map.addSource("points", { type: "geojson", data: EMPTY, cluster: true, clusterMaxZoom: 11, clusterRadius: 44, promoteId: "slug" });
      // Names first, so they are drawn under the markers; the markers are placed first (top layer first) and names avoid them.
      map.addLayer(labelLayer("labels", "points", 21, ["!", ["has", "point_count"]]));
      map.addLayer({
        id: "clusters",
        type: "symbol",
        source: "points",
        filter: ["has", "point_count"],
        layout: { ...BLOCKING_LAYOUT, "icon-image": ["concat", "c:", ["get", "point_count_abbreviated"]] },
      });
      map.addLayer({ id: "points", type: "symbol", source: "points", filter: ["!", ["has", "point_count"]], layout: { ...BLOCKING_LAYOUT, "icon-image": ["get", "icon"] } });
      // The selected marker does not move names aside, or hovering would reshuffle the names around it; its own name is hidden instead.
      map.addSource("selected", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "selected", type: "symbol", source: "selected", layout: { ...SYMBOL_LAYOUT, "icon-image": ["get", "icon"] } });
      map.addSource("spot", { type: "geojson", data: EMPTY });
      map.addLayer({
        id: "spot",
        type: "circle",
        source: "spot",
        paint: { "circle-radius": 6, "circle-color": INK, "circle-stroke-color": "#fff", "circle-stroke-width": 2.5 },
      });
      map.addSource("user", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "user-halo", type: "circle", source: "user", paint: { "circle-radius": 14, "circle-color": USER_COLOR, "circle-opacity": 0.18 } });
      map.addLayer({
        id: "user",
        type: "circle",
        source: "user",
        paint: { "circle-radius": 6, "circle-color": USER_COLOR, "circle-stroke-color": "#fff", "circle-stroke-width": 2.5 },
      });
      setReady(true);
      report();
    });

    map.on("moveend", report);

    // Mouse or finger, per interaction: the pointer events come before the mouse events and clicks a tap also sends.
    const surface = map.getCanvasContainer();
    const notePointer = (event: PointerEvent) => (pointer.current = event.pointerType);
    surface.addEventListener("pointerdown", notePointer, true);
    surface.addEventListener("pointermove", notePointer, true);
    const usesMouse = () => mouseLike(pointer.current);

    // What is under the pointer: a marker, a name or a cluster. A name hidden beside the selected marker is not a
    // target, except the hovered place's own: hovering its name hides it, and the pointer is still on it.
    // The hovered place holds on while the pointer is near it (`hoverHit`), so its card doesn't flicker at the edge of its marker or name.
    const placeAt = (point: { x: number; y: number }, keep: string | null = null) =>
      hoverHit(
        map,
        point,
        ["selected", "points", "labels", "clusters"],
        keep,
        (hit) => (hit.layer.id === "clusters" ? null : String(hit.properties.slug)),
        (hit) => !(hit.layer.id === "labels" && hit.state.hidden && String(hit.properties.slug) !== keep)
      );

    let hovered: string | null = null;
    const hoverTo = (slug: string | null) => {
      if (slug === hovered) return;
      hovered = slug;
      live.current.onHover(slug);
    };
    // Markers and names show their card on hover (owner, 2026-12-05). The hovered card lets the pointer through
    // (components/map/map-view.tsx), so a card that lands on the hovered name doesn't take the hover from it.
    map.on("mousemove", (event) => {
      if (!usesMouse()) return;
      const hit = placeAt(event.point, hovered);
      map.getCanvas().style.cursor = hit ? "pointer" : "";
      hoverTo(hit && hit.layer.id !== "clusters" ? String(hit.properties.slug) : null);
    });
    map.on("mouseout", () => {
      map.getCanvas().style.cursor = "";
      hoverTo(null);
    });

    let menuTimer: number | undefined;
    const cancelMenu = () => window.clearTimeout(menuTimer);
    map.on("dblclick", cancelMenu);
    map.on("movestart", cancelMenu);

    map.on("click", (event) => {
      cancelMenu();
      const { selected: open, spot: menu } = live.current;
      if (menu) setSpot(null);
      const hit = placeAt(event.point, usesMouse() ? hovered : null);
      if (!hit) {
        // A card or the menu open: this click only closes it. Otherwise, after a moment, offer to add a place here.
        if (menu || open) {
          hoverTo(null);
          live.current.onDismiss();
          return;
        }
        if (map.getLayer("popularity")) {
          map.easeTo({ center: event.lngLat, zoom: Math.min(map.getZoom() + 2, map.getMaxZoom()), duration: 400 });
          return;
        }
        const at = event.lngLat.wrap();
        menuTimer = window.setTimeout(() => setSpot({ lat: at.lat, lon: at.lng }), MENU_DELAY_MS);
        return;
      }
      if (hit.layer.id === "clusters") {
        const geometry = hit.geometry as GeoJSON.Point;
        const source = map.getSource("points") as GeoJSONSource;
        source
          .getClusterExpansionZoom(Number(hit.properties.cluster_id))
          .then((zoom) => map.easeTo({ center: geometry.coordinates as [number, number], zoom: zoom + 0.5, duration: 450 }))
          .catch(() => undefined);
        return;
      }
      const slug = String(hit.properties.slug);
      // A finger has no hover: the first tap shows the card, the next opens the page.
      if (!usesMouse() && open !== slug) live.current.onTap(slug);
      else live.current.onOpen(slug);
    });

    return () => {
      cancelMenu();
      surface.removeEventListener("pointerdown", notePointer, true);
      surface.removeEventListener("pointermove", notePointer, true);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const points = entries.flatMap((entry) =>
      entry.lat === null || entry.lon === null
        ? []
        : [{ slug: entry.slug, title: entry.title, kind: entry.kind, level: entry.level?.min ?? null, lat: entry.lat, lon: entry.lon }]
    );
    (mapRef.current?.getSource("points") as GeoJSONSource | undefined)?.setData(pointsToGeoJSON(points));
  }, [entries, ready]);

  const fittedCounty = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!heatmapCounty) {
      fittedCounty.current = null;
      return;
    }
    if (!ready || !map || !entries.length || fittedCounty.current === heatmapCounty) return;
    const xs = entries.map(entry => entry.lon!);
    const ys = entries.map(entry => entry.lat!);
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]],
      { padding: 48, maxZoom: 12, duration: 500 });
    fittedCounty.current = heatmapCounty;
  }, [ready, heatmapCounty, entries]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !views) return;
    const sites = [];
    for (const entry of entries) {
      const count = views.get(entry.slug);
      if (!count || entry.lat === null || entry.lon === null) continue;
      sites.push({ lat: entry.lat, lon: entry.lon, count });
    }
    const features = sites.map(({ lat, lon, count }): GeoJSON.Feature<GeoJSON.Point> => ({
      type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties: { count },
    }));
    // Cluster badges count places, which is misleading beside the traffic scale.
    map.setLayoutProperty("clusters", "visibility", "none");
    for (const id of ["points", "labels"]) map.setLayerZoomRange(id, 8, 24);
    map.addSource("popularity", { type: "geojson", data: { type: "FeatureCollection", features } });
    map.addLayer({
      id: "popularity", source: "popularity", type: "heatmap",
      paint: {
        "heatmap-weight": ["get", "count"],
        "heatmap-radius": heatRadius,
        "heatmap-intensity": heatIntensity(sites),
        "heatmap-opacity": 0.78,
        "heatmap-color": heatColors,
      },
    }, "labels");
    return () => {
      if (mapRef.current !== map) return;
      map.setLayoutProperty("clusters", "visibility", "visible");
      for (const id of ["points", "labels"]) map.setLayerZoomRange(id, 0, 24);
      map.removeLayer("popularity");
      map.removeSource("popularity");
    };
  }, [entries, ready, views]);

  useEffect(() => {
    if (!ready) return;
    const entry = selected ? entries.find((candidate) => candidate.slug === selected) : null;
    const data: GeoJSON.FeatureCollection =
      entry && entry.lat !== null && entry.lon !== null
        ? {
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: [entry.lon, entry.lat] },
                properties: { slug: entry.slug, title: entry.title, icon: markerImageId(entry.kind, entry.level?.min ?? null, "l") },
              },
            ],
          }
        : EMPTY;
    const map = mapRef.current;
    (map?.getSource("selected") as GeoJSONSource | undefined)?.setData(data);
    if (!map || !selected) return;
    map.setFeatureState({ source: "points", id: selected }, { hidden: true });
    return () => {
      if (mapRef.current === map) map.removeFeatureState({ source: "points", id: selected }, "hidden");
    };
  }, [selected, entries, ready]);

  useEffect(() => {
    if (!ready) return;
    const data: GeoJSON.FeatureCollection = userPosition
      ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [userPosition[1], userPosition[0]] }, properties: {} }] }
      : EMPTY;
    (mapRef.current?.getSource("user") as GeoJSONSource | undefined)?.setData(data);
  }, [userPosition, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    map.flyTo({ center: [focus.lon, focus.lat], zoom: focus.exact ? focus.zoom : Math.max(map.getZoom(), focus.zoom), duration: 700, essential: true });
  }, [focus]);

  // The menu's spot, marked on the map while the menu is open; Escape closes it.
  useEffect(() => {
    if (!ready) return;
    const data: GeoJSON.FeatureCollection = spot
      ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [spot.lon, spot.lat] }, properties: {} }] }
      : EMPTY;
    (mapRef.current?.getSource("spot") as GeoJSONSource | undefined)?.setData(data);
    if (!spot) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setSpot(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spot, ready]);

  const cardEntry = cardFor ? entries.find((entry) => entry.slug === cardFor) : undefined;
  const cardLat = cardEntry?.lat ?? null;
  const cardLon = cardEntry?.lon ?? null;

  // Keep the card and the menu beside their points while the map moves, before the browser paints.
  useLayoutEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const at = cardLat !== null && cardLon !== null ? { lat: cardLat, lon: cardLon } : null;
    const place = () => {
      const wide = window.matchMedia(WIDE).matches;
      besidePoint(map, cardBox.current, wide ? at : null, CARD_GAP);
      besidePoint(map, menuBox.current, spot, MENU_GAP);
    };
    place();
    map.on("move", place);
    map.on("resize", place);
    const observer = new ResizeObserver(place);
    for (const box of [cardBox.current, menuBox.current]) if (box) observer.observe(box);
    return () => {
      map.off("move", place);
      map.off("resize", place);
      observer.disconnect();
    };
  }, [ready, cardLat, cardLon, spot]);

  // On a phone the card covers the bottom of the map: move the map up when the tapped place would be under it.
  useLayoutEffect(() => {
    const map = mapRef.current;
    const box = cardBox.current;
    if (!ready || !map || !box || cardLat === null || cardLon === null || window.matchMedia(WIDE).matches || mouseLike(pointer.current)) return;
    const point = map.project([cardLon, cardLat]);
    const clear = box.offsetTop - 32;
    if (point.y > clear) map.panBy([0, point.y - clear], { duration: 300 });
  }, [ready, cardLat, cardLon]);

  return (
    <div className="relative h-full w-full">
      <div ref={container} className="h-full w-full" />
      {card ? (
        <div
          ref={cardBox}
          className="pointer-events-none absolute inset-x-2 bottom-2 z-[600] flex max-h-[60%] flex-col sm:bottom-auto sm:left-0 sm:right-auto sm:top-0 sm:max-h-[calc(100%-1rem)] sm:w-[320px] sm:[&:not([data-placed])]:invisible"
        >
          {card}
        </div>
      ) : null}
      {spot ? <AddHereMenu ref={menuBox} lat={spot.lat} lon={spot.lon} className="absolute left-0 top-0 z-[650] [&:not([data-placed])]:invisible" /> : null}
    </div>
  );
}

/** A mouse (it can hover), not a finger or pen; before any pointer is seen, what the device says. */
function mouseLike(pointerType: string | null) {
  return pointerType ? pointerType === "mouse" : !window.matchMedia("(hover: none)").matches;
}

/** Moves `box` beside the point `at` (`placeBeside`), or back to where its classes put it when `at` is null. */
function besidePoint(map: MapLibreMap, box: HTMLElement | null, at: Spot | null, gap: number) {
  if (!box) return;
  if (box.style.maxHeight) box.style.maxHeight = "";
  if (!at) {
    box.style.transform = "";
    box.removeAttribute("data-placed");
    return;
  }
  const area = map.getContainer();
  const room = { width: area.clientWidth, height: area.clientHeight };
  const point = map.project([at.lon, at.lat]);
  const place = () => placeBeside(point, { width: box.offsetWidth, height: box.offsetHeight }, room, { gap, margin: EDGE });
  let spot = place();
  // No side has room for all of it (a tall card on a map of middling width, the point mid-height): shorten it to the
  // room above or below the point, where it scrolls, rather than cover the marker.
  if (!spot.fits) {
    const tallest = Math.max(room.height - EDGE - (point.y + gap), point.y - gap - EDGE);
    if (tallest >= MIN_HEIGHT) {
      box.style.maxHeight = `${Math.floor(tallest)}px`;
      spot = place();
    }
  }
  box.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
  box.setAttribute("data-placed", "");
}
