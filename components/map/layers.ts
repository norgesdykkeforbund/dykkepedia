/**
 * Map settings shared by server-rendered code and the MapLibre components.
 * Nothing here imports MapLibre.
 */
import type { CmasLevel } from "@/lib/cmas";
import type { EntryKind } from "@/lib/content/types";

// Evenly spaced samples of Matplotlib's magma, from low to high density.
const magma = [
  "#000004", "#1d1147", "#51127c", "#832681", "#b73779",
  "#e75263", "#fc8961", "#fec488", "#fcfdbf",
] as const;

// Use the same continuous ramp for the shader and the legend. Give the
// low end extra color resolution so quieter sites are still distinguishable.
export const heatTicks = [1, 10, 25, 50, 100] as const;
const ceiling = heatTicks[4];
export const heatGradient = `linear-gradient(to right, ${magma.join(", ")})`;

// MapLibre's Gaussian peaks at 1 / sqrt(2π). Normalize its center so an
// isolated site with 25 views yields 0.25 density. Nearby tails add smoothly.
export const heatIntensity = Math.sqrt(2 * Math.PI) / ceiling;
// Grow the blending radius most at regional zooms, then ease into a cap
// so a single site cannot cover the whole map at dive-planning scale.
export const heatRadius = ["interpolate", ["linear"], ["zoom"],
  2, 18, 4, 26, 7, 44, 9, 76, 10, 108, 11, 144, 12, 170, 14, 192,
] satisfies import("maplibre-gl").ExpressionSpecification;

// Fade low densities gradually instead of outlining each site in black.
const heatAlpha = ["18", "55", "88", "b8", "dc", "ef", "fa", "ff", "ff"];
export const heatColors = ["interpolate", ["linear"], ["heatmap-density"],
  0, "rgba(0,0,4,0)",
  ...magma.flatMap((color, i) => {
    const j = Math.floor(i / 2);
    const value = i % 2 ? (heatTicks[j] + heatTicks[j + 1]) / 2 : heatTicks[j];
    return [value / ceiling, color + heatAlpha[i]];
  }),
] satisfies import("maplibre-gl").ExpressionSpecification;

const KARTVERKET = '© <a href="https://www.kartverket.no/">Kartverket</a>';

/** The one base map: OpenStreetMap. Sea depth from Kartverket is drawn on top when zoomed in. */
export const BASE_LAYER = {
  tiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxzoom: 19,
};

const depthTiles = (layers: string) =>
  `https://wms.geonorge.no/skwms1/wms.dybdedata2?service=WMS&version=1.3.0&request=GetMap&layers=${layers}&styles=&crs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png&transparent=true`;

/**
 * Sea depth from Kartverket's chart data, only drawn close up where it is
 * useful: depth bands and contours from zoom 12, sounding numbers from 15.
 */
export const DEPTH_LAYER = {
  tiles: depthTiles("Dybdelag,Dybdekontur,skjaer_punkt"),
  soundings: depthTiles("Dybdepunkt"),
  attribution: `${KARTVERKET} dybdedata, ikke for navigasjon`,
  minzoom: 12,
  soundingsMinzoom: 15,
};

/** Token colours as hex: map paint does not understand oklch() or CSS variables. */
export const KIND_COLOR: Record<EntryKind, string> = {
  dive_site: "#00838a",
  wreck: "#ac4a1e",
  club: "#40438d",
  shop: "#334a62",
};

export const LEVEL_COLOR: Record<CmasLevel, string> = {
  junior: "#32a88e",
  "1": "#2a904b",
  "2": "#cb7f00",
  "3": "#c93029",
  trimix: "#3a2659",
  cave: "#3a2659",
};

export const INK = "#06183d";
export const USER_COLOR = "#007df3";

/**
 * Place names drawn on the map need glyphs, which MapLibre loads as
 * signed-distance-field ranges of 256 characters. We serve our own from
 * `public/glyphs/` (Noto Sans, SIL OFL 1.1, NOTICE.md) instead of a
 * third-party glyph server: no outside request, and they are cached with the
 * site. Only these ranges are there: Latin-1 (æ ø å), Latin Extended-A and
 * General Punctuation (– — ’ “ ” …).
 */
export const LABEL_FONT = "noto-sans-bold";
const GLYPH_RANGES: [number, number][] = [
  [0, 511],
  [8192, 8447],
];

/** The name to draw beside a marker, or "" when it has a character we have no glyph for (the card still shows it). */
export function mapLabel(title: string): string {
  for (const char of title) {
    const code = char.codePointAt(0)!;
    if (!GLYPH_RANGES.some(([from, to]) => code >= from && code <= to)) return "";
  }
  return title.trim();
}

/** Map position as stored: center is [lat, lon]. */
export type MapView = { center: [number, number]; zoom: number };
export type Bounds = { south: number; west: number; north: number; east: number };

const VIEW_KEY = "dykkepedia.mapView";

export function readStoredView(): MapView | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "null") as MapView | null;
    if (!parsed || !Array.isArray(parsed.center) || !parsed.center.every(Number.isFinite) || !Number.isFinite(parsed.zoom)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function storeView(view: MapView) {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch {
    // storage unavailable
  }
}

/** Where the search wants the map to go; `slug` also opens that place's card. */
export type MapFocus = { lat: number; lon: number; zoom: number; slug?: string };

export const MAP_FOCUS_EVENT = "dykkepedia:kart";

/**
 * Moves the map, from outside it (the search in the site header). On the
 * map page the map listens for the event; `store` also saves the spot as the
 * map's last view, so the map opens there when it is not on screen yet.
 */
export function showOnMap(focus: MapFocus, { store = false }: { store?: boolean } = {}) {
  if (store) storeView({ center: [focus.lat, focus.lon], zoom: focus.zoom });
  else window.dispatchEvent(new CustomEvent<MapFocus>(MAP_FOCUS_EVENT, { detail: focus }));
}
