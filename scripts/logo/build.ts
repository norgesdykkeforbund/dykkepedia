/**
 * Writes every logo file from the parts in scripts/logo/parts.ts (docs/logo.md says how those were made):
 *
 *   bun scripts/logo/build.ts                     public/logo/*.svg (two of them are the header's pictures), the header's
 *                                                 bubbles and their CSS (components/site-logo-markup.ts, site-logo.css),
 *                                                 app/icon.svg, app/apple-icon.png, app/favicon.ico
 *   bun scripts/logo/build.ts --variations <dir>  also the variations shown to the owner, as SVG files in <dir>
 *
 * The PNG and ICO files are rasterised with sharp, which Next brings along (it is not a dependency of its own here).
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ARROW, CORNER, DIVER, FIRST_E_DX, LETTERS, SECOND_K_DX, STEM, TAGLINE, TAGLINE_STROKE } from "./parts";

const ROOT = path.resolve(import.meta.dirname, "../..");

/** Path data moved along x (the parts use absolute M, L, C and Z only, so every other number is an x). */
function shiftX(d: string, dx: number): string {
  let i = 0;
  return d.replace(/-?\d*\.?\d+/g, (m) => (i++ % 2 === 0 ? String(Math.round((Number(m) + dx) * 100) / 100) : m));
}
const YKKEPEDIA = [LETTERS.y, LETTERS.k, shiftX(LETTERS.k, SECOND_K_DX), shiftX(LETTERS.e, FIRST_E_DX), LETTERS.p, LETTERS.e, LETTERS.d, LETTERS.i, LETTERS.a].join("");

type Rgb = [number, number, number];
type Theme = { top: Rgb; bottom: Rgb; diver: string };
/** The original colours: black diver, letters black at the cap line to #004bbe at the foot of the «p» stem. */
const LIGHT: Theme = { top: [0, 0, 0], bottom: [0, 75, 190], diver: "#000" };
/** For the navy header: white diver, letters white to sky blue. */
const DARK: Theme = { top: [255, 255, 255], bottom: [111, 168, 255], diver: "#fff" };

const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
/**
 * The gradient of the letters as measured down the «k» stem of the bitmap: not quite linear (slow at the top),
 * so it has a stop for every twelve rows. It ends at y 70; below that the last colour goes on (the arrow).
 */
const RAMP: Array<[y: number, share: number]> = [[8, 0], [24, 0.232], [36, 0.453], [48, 0.679], [60, 0.879], [70, 1]];
const mix = (t: Theme, share: number) => hex(t.top.map((v, i) => v + (t.bottom[i] - v) * share));
const gradient = (t: Theme, id: string) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="70">${RAMP.map(([y, s]) => `<stop offset="${Math.round(((y - 8) / 62) * 1000) / 1000}" stop-color="${mix(t, s)}"/>`).join("")}</linearGradient>`;

const n = (v: number) => String(Math.round(v * 100) / 100);
/** The arrow under the «p»: the stem from where the gradient ends, then a head `head` times the original's, down to `tip`. */
function arrow(tip: number, head = 1): string {
  const top = tip - (ARROW.tip - ARROW.headTop) * head, half = (ARROW.headWidth / 2) * head;
  const { left, right, mid, arrowFrom } = STEM;
  if (top <= arrowFrom) return `M${n(mid - half)} ${n(top)}H${n(mid + half)}L${n(mid)} ${n(tip)}Z`;
  return `M${left} ${arrowFrom}H${right}V${n(top)}H${n(mid + half)}L${n(mid)} ${n(tip)}L${n(mid - half)} ${n(top)}H${left}Z`;
}

type Logo = {
  theme: Theme;
  /** x, y, width, height in the parts' coordinates. */
  box: [number, number, number, number];
  /** Where the arrow ends and how large its head is; none for the mark. */
  arrow?: { tip: number; head?: number; ticks?: number[] };
  /** Only the diver and the D. */
  mark?: boolean;
  tagline?: boolean;
  beta?: boolean;
  /**
   * The diver breathes out (BUBBLES below): "frozen" draws the bubbles mid-rise, "loop" has them rise for ever
   * with CSS inside the file. The header's own bubbles are drawn into the page apart from the picture (headerBubbles).
   */
  bubbles?: "frozen" | "loop";
  /** A colour to fill the box with, behind everything. */
  background?: string;
};

/**
 * The flag of the 2010 picture: 13.75 x 10 (the flag's 22:16), tilted 11 degrees, measured off the bitmap. The
 * bars have the flag's own widths, 6-1-2-1-6 down and 12-1-2-1-6 along: the bitmap has the hoist on the right.
 */
const FLAG = `<g transform="rotate(-11 98.5 62.2)"><path fill="#ef2b2d" d="M91.6 57.2h13.75v10h-13.75z"/><path fill="#fff" d="M99.1 57.2h2.5v10h-2.5zM91.6 60.95h13.75v2.5h-13.75z"/><path fill="#002868" d="M99.73 57.2h1.25v10h-1.25zM91.6 61.58h13.75v1.25h-13.75z"/></g>`;

// ---------------------------------------------------------------------------------------------------------------
// Bubbles: the diver breathes out when the header's logo is hovered or focused.
// ---------------------------------------------------------------------------------------------------------------
/**
 * His mouth is at about x 108, y 36, under the gap between the tank (to x 104) and the D (from x 112). The bubbles
 * leave it small, rise through that gap, and grow, wobble and fade above the cap line. They are gone well inside
 * the header's row at both sizes the logo is shown (the row's upper edge is 31 units above the picture's top at
 * 40 px high, 43 at 33 px).
 *
 * One breath is five bubbles in 0.83 s; a bubble takes BUBBLE_SECONDS from the mouth to nothing, then leaves again.
 */
const BUBBLE_SECONDS = 1.4;
/** A bubble's size at the mouth, as a share of its full size. */
const BUBBLE_START = 0.32;
/** Seconds from one side of the wobble to the other. */
const WOBBLE_SECONDS = 0.35;
/** Breaths per hover: the pointer can rest on the logo and focus can stay on it, so the bubbles stop by themselves. */
const BREATHS = 3;
const MOUTH_Y = 35;
/** For each: x at the mouth, full radius, rise and sideways drift (units), wobble to each side at full size, and when it leaves (s). */
const BUBBLES = [
  { x: 108, r: 4.2, rise: 54, drift: -3, wobble: 1.6, at: 0 },
  { x: 109.2, r: 3.2, rise: 49, drift: -1, wobble: -1.2, at: 0.17 },
  { x: 107.4, r: 6, rise: 52, drift: -5, wobble: 2, at: 0.36 },
  { x: 108.8, r: 3.8, rise: 51, drift: -2, wobble: -1.5, at: 0.58 },
  { x: 107.8, r: 5, rise: 54, drift: -4, wobble: 1.8, at: 0.83 },
];
/** White rings with a little white in them. At the header's size a unit is under half a pixel, so the ring is heavy. */
const BUBBLE_STROKE = 2.1;
const BUBBLE_PAINT = `fill="#fff" fill-opacity=".4" stroke="#fff"`;
/** A bubble's opacity along its way (share of the way, opacity): in quickly, out over the upper half. */
const BUBBLE_OPACITY: Array<[way: number, opacity: number]> = [[0, 0], [0.12, 1], [0.55, 0.9], [1, 0]];
/** The frozen picture: this long after the breath began every bubble is on its way, spread from the mouth to nearly gone. */
const FROZEN_AT = 2.4;

/**
 * The CSS that moves the bubbles: in the page (`forPage`) under a link with `data-dl`, three breaths long; in a
 * file of its own for ever. The header sets `data-dl` when the logo is hovered or focused and takes it away when
 * the last bubble is gone (components/site-header.tsx), so the breaths play to their end and the last bubbles fade
 * out as usual, however soon the pointer leaves (owner, 2026-12-05). Nothing moves for a reader who asks for less
 * motion; phones have no hover.
 * `translate` and `scale` carry the rise and the growth and `transform` the wobble, so each keeps its own timing
 * (the wobble is inside the scale: it widens as the bubble grows). The page can shorten the rise with --dl-rise:
 * where it shows only the diver and the D, larger, the row's upper edge is nearer.
 */
function bubbleCss(forPage: boolean): string {
  const breaths = forPage ? String(BREATHS) : "infinite";
  const swings = forPage ? String(Math.round((BREATHS * BUBBLE_SECONDS) / WOBBLE_SECONDS)) : "infinite";
  const run = `animation:dl-rise ${BUBBLE_SECONDS}s linear var(--t) ${breaths},dl-wob ${WOBBLE_SECONDS}s ease-in-out var(--t) ${swings} alternate`;
  const rules = forPage ? `a[data-dl] .dl-b circle{${run}}` : `.dl-b circle{${run}}`;
  const last = BUBBLE_OPACITY.length - 1;
  const rise = BUBBLE_OPACITY.map(([way, opacity], i) =>
    i === 0 ? `0%{translate:0 0;scale:${BUBBLE_START};opacity:${opacity}}`
    : i === last ? `to{translate:var(--d) calc(var(--h)*var(--dl-rise,1));scale:1;opacity:${opacity}}`
    : `${n(way * 100)}%{opacity:${opacity}}`).join("");
  return [
    `.dl-b circle{opacity:0;transform-box:fill-box;transform-origin:center}`,
    ...BUBBLES.map((b, i) => `.dl-b :nth-child(${i + 1}){--h:${-b.rise}px;--d:${b.drift}px;--w:${b.wobble}px;--t:${b.at}s}`),
    `@media (prefers-reduced-motion:no-preference){${rules}}`,
    `@keyframes dl-rise{${rise}}`,
    `@keyframes dl-wob{from{transform:translateX(calc(var(--w)*-1))}to{transform:translateX(var(--w))}}`,
  ].join("\n");
}

/** CSS's ease-in-out, cubic-bezier(.42, 0, .58, 1). */
function easeInOut(x: number): number {
  let u = x; // the curve's parameter at this x, by Newton's method
  for (let i = 0; i < 8; i++) {
    const at = 3 * (1 - u) ** 2 * u * 0.42 + 3 * (1 - u) * u * u * 0.58 + u ** 3;
    const slope = 3 * (1 - u) ** 2 * 0.42 + 6 * (1 - u) * u * 0.16 + 3 * u * u * 0.42;
    u -= (at - x) / slope;
  }
  return 3 * (1 - u) * u * u + u ** 3;
}
/** Where a bubble is `seconds` after the breath began: what the keyframes above come to. */
function bubbleAt(b: (typeof BUBBLES)[number], seconds: number) {
  const since = seconds - b.at;
  const way = (since % BUBBLE_SECONDS) / BUBBLE_SECONDS;
  const size = BUBBLE_START + (1 - BUBBLE_START) * way;
  const swing = Math.floor(since / WOBBLE_SECONDS), part = easeInOut(since / WOBBLE_SECONDS - swing);
  const side = (swing % 2 === 0 ? 2 * part - 1 : 1 - 2 * part) * b.wobble;
  let opacity = 0;
  for (let i = 1; i < BUBBLE_OPACITY.length; i++) {
    const [from, o0] = BUBBLE_OPACITY[i - 1], [to, o1] = BUBBLE_OPACITY[i];
    if (way >= from && way <= to) opacity = o0 + ((o1 - o0) * (way - from)) / (to - from);
  }
  return { x: b.x + b.drift * way + side * size, y: MOUTH_Y - b.rise * way, size, opacity };
}
function bubbleMarkup(frozen: boolean): string {
  const circles = BUBBLES.map((b) => {
    if (!frozen) return `<circle cx="${b.x}" cy="${MOUTH_Y}" r="${b.r}"/>`;
    const at = bubbleAt(b, FROZEN_AT);
    return `<circle cx="${n(at.x)}" cy="${n(at.y)}" r="${n(b.r * at.size)}" stroke-width="${n(BUBBLE_STROKE * at.size)}" opacity="${n(at.opacity)}"/>`;
  });
  return `<g${frozen ? "" : ' class="dl-b"'} ${BUBBLE_PAINT} stroke-width="${BUBBLE_STROKE}">${circles.join("")}</g>`;
}

/** The inside of the logo's <svg>, and the viewBox that goes with it. */
function logoParts(o: Logo): { viewBox: string; inner: string } {
  const t = o.theme, dark = t === DARK;
  const [x, y, w, h] = o.box;
    const defs: string[] = [gradient(t, "g")];
  // On navy the white diver would melt into the pale top of the D: cut a thin gap around him out of the letter.
  if (dark) defs.push(`<path id="${"d"}" d="${DIVER}"/>`, `<mask id="${"k"}" maskUnits="userSpaceOnUse" x="100" y="0" width="90" height="80"><path fill="#fff" d="M100 0h90v80h-90z"/><use href="#${"d"}" stroke="#000" stroke-width="3" stroke-linejoin="round"/></mask>`);
  const paint = `url(#${"g"})`;
  const letters = `<g fill="${paint}" stroke="${paint}" stroke-width="${2 * CORNER}" stroke-linejoin="round" fill-rule="evenodd"><path${dark ? ` mask="url(#${"k"})"` : ""} d="${LETTERS.D}"/>${o.mark ? "" : `<path d="${YKKEPEDIA}"/>`}</g>`;
  let arrowPart = "";
  if (o.arrow) {
    const ticks = (o.arrow.ticks ?? []).map((ty) => `M${STEM.right} ${ty}h7v2.4h-7z`).join("");
    arrowPart = `<path fill="${hex(t.bottom)}" d="${arrow(o.arrow.tip, o.arrow.head)}${ticks}"/>\n`;
  }
  const diver = dark ? `<use href="#${"d"}" fill="${t.diver}"/>` : `<path fill="${t.diver}" d="${DIVER}"/>`;
  const tagline = o.tagline ? `<path fill="${dark ? "#fff" : "#000"}" stroke="${dark ? "#fff" : "#000"}" stroke-width="${TAGLINE_STROKE}" d="${TAGLINE}"/>\n` : "";
  // The 2010 picture also put a small Norwegian flag on the diver's hip.
  const flag = o.tagline ? `\n${FLAG}` : "";
  const background = o.background ? `<path fill="${o.background}" d="M${x} ${y}h${w}v${h}h${-w}z"/>\n` : "";
  const style = o.bubbles === "loop" ? `<style>${bubbleCss(false)}</style>\n` : "";
  const bubbles = o.bubbles ? `\n${bubbleMarkup(o.bubbles === "frozen")}` : "";
  return {
    viewBox: `${x} ${y} ${w} ${h}`,
    inner: `<defs>${defs.join("")}</defs>
${style}${background}${letters}
${arrowPart}${tagline}${diver}${flag}${bubbles}`,
  };
}
/** A logo file. */
function logo(o: Logo): string {
  const { viewBox, inner } = logoParts(o);
  // Outlined BETA fits below the baseline without changing the header or the bubble coordinates.
  const beta = o.beta ? `<path transform="${o.mark ? "translate(4 77) scale(.86)" : "translate(507 73)"}" fill="#ff565a" fill-rule="evenodd" d="M0 0h8q7 0 7 5 0 3-3 4 4 1 4 5 0 6-8 6H0zM5 4v4h3q2 0 2-2t-2-2zM5 12v4h3q3 0 3-2t-3-2zM19 0h14v4H24v4h8v4h-8v4h9v4H19zM35 0h17v4h-6v16h-5V4h-6zM57 0h6l7 20h-5l-1.5-4h-7L55 20h-5zM60 5l-2.3 7h4.6z"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="Dykkepedia${o.beta ? " beta" : ""}">
${inner}${beta}
</svg>
`;
}

// ---------------------------------------------------------------------------------------------------------------
// The square icon (the browser tab, the home screen): the diver holding the D, on a tile.
//
// The mark is twice as wide as it is high, so whole it is small in a square and the fins are thin lines. Here the
// tile is cropped around the D: the diver's tank, body and arms fill the left and the bottom, and his legs leave
// by the left edge. The D is drawn again on the 64 grid in steps of 4 (9 x 8 px at 16 px, strokes of 2), so its
// edges fall on pixel edges at 16 and 32 px; the diver is the logo's own, at half size, drawn 2 units heavier so
// his notches close and the tank is two whole pixels at 16 px, and a gap of 2 units is cut out of the D around him.
// ---------------------------------------------------------------------------------------------------------------
/** The header's navy, Norges Dykkeforbund's #001947 (oklch(0.2299 0.0924 259.73), app/globals.css). */
const NAVY = "#001947";
/** The D on the grid: left, top, width, height, and the thickness of its stem, its bars and its bowl. */
const ICON_D = { x: 24, y: 8, w: 36, h: 32, stem: 8, bar: 8, bowl: 8, corner: 2 };
/**
 * The diver in the tile: the logo's diver at this scale, placed as the logo has him against the D's lower left
 * corner (114.25, 64 there), then moved by dx, dy so the tank begins on a pixel edge at 16 px.
 */
const ICON_DIVER = { scale: 0.5, heavier: 2, gap: 2, dx: -0.875, dy: 1.2 };
function iconD(): string {
  const { x, y, w, h, stem, bar, bowl, corner: r } = ICON_D;
  const outer = h / 2, inner = (h - 2 * bar) / 2, innerX = x + w - bowl - inner;
  return (
    `M${x + r} ${y}H${x + w - outer}A${outer} ${outer} 0 0 1 ${x + w - outer} ${y + h}H${x + r}a${r} ${r} 0 0 1-${r}-${r}V${y + r}a${r} ${r} 0 0 1 ${r}-${r}Z` +
    `M${x + stem} ${y + bar}V${y + h - bar}H${innerX}A${inner} ${inner} 0 0 0 ${innerX} ${y + bar}Z`
  );
}
/**
 * `corner`: 14 for the browser tab; 0 for the home-screen icon, which the phone rounds itself.
 * `theme`: DARK is the white diver on the navy tile (the one the site uses); LIGHT the black diver on a white tile.
 */
function icon(corner: number, theme: Theme = DARK): string {
  const { x, y, h } = ICON_D, { scale, heavier, gap, dx, dy } = ICON_DIVER;
  const tile = theme === DARK ? NAVY : "#fff";
  const place = `transform="translate(${n(x - 114.25 * scale + dx)} ${n(y + h - 64 * scale + dy)}) scale(${scale})"`;
  // The logo's gradient over the D's height (the logo's runs from y 8 to 70; the stops keep their shares).
  const stops = RAMP.map(([at, share]) => `<stop offset="${n((at - 8) / 62)}" stop-color="${mix(theme, share)}"/>`).join("");
  const shape = corner ? `<rect width="64" height="64" rx="${corner}"` : `<path d="M0 0h64v64H0z"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="${y}" x2="0" y2="${y + h}">${stops}</linearGradient><clipPath id="c">${shape}/></clipPath><path id="d" d="${DIVER}"/><mask id="k" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><path fill="#fff" d="M0 0h64v64H0z"/><use href="#d" ${place} stroke="#000" stroke-width="${n((heavier + 2 * gap) / scale)}" stroke-linejoin="round"/></mask></defs>
${shape} fill="${tile}"/>
<g clip-path="url(#c)"><path mask="url(#k)" fill="url(#g)" fill-rule="evenodd" d="${iconD()}"/><use href="#d" ${place} fill="${theme.diver}" stroke="${theme.diver}" stroke-width="${n(heavier / scale)}" stroke-linejoin="round"/></g>
</svg>
`;
}
const png = (svg: string, size: number) => sharp(Buffer.from(svg), { density: (72 * size) / 64 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
/** An .ico file holding PNG pictures (every browser that still asks for /favicon.ico reads those). */
function ico(pictures: Array<{ size: number; data: Buffer }>): Buffer {
  const header = Buffer.alloc(6 + 16 * pictures.length);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(pictures.length, 4);
  let offset = header.length;
  pictures.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size, at); header.writeUInt8(size, at + 1); // width, height
    header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6); // colour planes, bits per pixel
    header.writeUInt32LE(data.length, at + 8); header.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...pictures.map((p) => p.data)]);
}

// ---------------------------------------------------------------------------------------------------------------
// What gets written
// ---------------------------------------------------------------------------------------------------------------
/** The whole original: x 0–577, y 4–118. */
const FULL: Logo["box"] = [0, 4, 577, 114];
/** The diver's hands are the lowest point of everything but the arrow (y 93.6): the short arrow ends there too. */
const SHORT_TIP = 93.6;
const SHORT: Logo["box"] = [2, 5, 577, 91];
const MARK: Logo["box"] = [2, 5, 178, 91];

/** The short arrow ends level with the diver's hands, so the word can be larger in the same height: the header's logo. */
const SHORT_ARROW = { tip: SHORT_TIP, head: 0.8 };
/**
 * The header's row around that logo at its larger size (40 px for the 91 units, 13.5 px of the row above it, 16 px
 * to its left): a picture in this box on the header's navy shows what the header shows.
 */
const ROW: Logo["box"] = [-34.4, -25.7, 649.8, 127.4];

// The header (components/site-logo.tsx) shows two of the files below as pictures: logo-short-on-dark from 480 px,
// mark-on-dark below. Only the bubbles are drawn into the page, waiting for the page's CSS, in an <svg> laid over
// the picture's left end: its viewBox is the mark's, so at the picture's height a unit is the same size in both and
// the bubbles leave the same mouth whichever picture is under them.
const headerBubbles = { viewBox: MARK.join(" "), inner: bubbleMarkup(false) };
const WRITTEN = "Written by scripts/logo/build.ts (docs/logo.md). Don't edit it: change the script or its parts and run it again.";

// Every drawing in both colourings: -on-light is the original (black diver), -on-dark the inverted (white diver).
// docs/logo.md says what each file is for.
const files: Record<string, string> = {};
for (const [ground, theme] of [["on-light", LIGHT], ["on-dark", DARK]] as const) {
  Object.assign(files, {
    // The logo as it was drawn in 2008.
    [`public/logo/dykkepedia-logo-${ground}.svg`]: logo({ theme, box: FULL, arrow: { tip: ARROW.tip } }),
    // With the short arrow.
    [`public/logo/dykkepedia-logo-short-${ground}.svg`]: logo({ theme, box: SHORT, arrow: SHORT_ARROW }),
    // The diver holding the D.
    [`public/logo/dykkepedia-mark-${ground}.svg`]: logo({ theme, box: MARK, mark: true }),
    // With the tagline and the flag of 2010.
    [`public/logo/dykkepedia-tagline-${ground}.svg`]: logo({ theme, box: [0, 4, 577, 147], arrow: { tip: ARROW.tip }, tagline: true }),
    // The square icon; it brings its own ground, the tile.
    [`public/logo/dykkepedia-icon-${ground}.svg`]: icon(14, theme),
  });
}
Object.assign(files, {
  "public/logo/dykkepedia-beta-on-dark.svg": logo({ theme: DARK, box: SHORT, arrow: SHORT_ARROW, beta: true }),
  "public/logo/dykkepedia-mark-beta-on-dark.svg": logo({ theme: DARK, box: MARK, mark: true, beta: true }),
  // For showing the header's hover outside the site: the bubbles stopped mid-rise, and rising for ever.
  "public/logo/dykkepedia-bubbles-on-dark.svg": logo({ theme: DARK, box: ROW, arrow: SHORT_ARROW, background: NAVY, bubbles: "frozen" }),
  "public/logo/dykkepedia-bubbles-animated-on-dark.svg": logo({ theme: DARK, box: ROW, arrow: SHORT_ARROW, background: NAVY, bubbles: "loop" }),
  "app/icon.svg": icon(14),
  "components/site-logo-markup.ts": `// ${WRITTEN}

/**
 * The header's pictures (in public/, each with its viewBox's width and height) and, as the inside of an <svg> with
 * BUBBLES.viewBox (the mark's), the bubbles laid over them. The bubbles are moved by site-logo.css.
 */
export const LOGO = { src: "/logo/dykkepedia-logo-short-on-dark.svg", width: ${SHORT[2]}, height: ${SHORT[3]} };
export const MARK = { src: "/logo/dykkepedia-mark-on-dark.svg", width: ${MARK[2]}, height: ${MARK[3]} };
export const BUBBLES = { viewBox: ${JSON.stringify(headerBubbles.viewBox)}, inner: ${JSON.stringify(headerBubbles.inner)} };
`,
  "components/site-logo.css": `/* ${WRITTEN} */
${bubbleCss(true)}
`,
});

// The variations the owner chose between on 2026-12-05 (docs/logo.md); number 2 is the header's.
const variations: Record<string, string> = {};
for (const [name, theme] of [["dark", DARK], ["light", LIGHT]] as const) {
  Object.assign(variations, {
    [`1-original-${name}.svg`]: logo({ theme, box: FULL, arrow: { tip: ARROW.tip } }),
    [`2-short-arrow-${name}.svg`]: logo({ theme, box: SHORT, arrow: SHORT_ARROW }),
    // At the header's size (40 px for 91 units, the word in the middle of the 56 px row) y 101.8 is the row's lower edge.
    [`3-arrow-to-the-edge-${name}.svg`]: logo({ theme, box: [2, 5, 577, 96.8], arrow: { tip: 101.8 } }),
    // The whole length of the original arrow, a smaller head, and depth marks along the stem.
    [`4-depth-gauge-${name}.svg`]: logo({ theme, box: FULL, arrow: { tip: ARROW.tip, head: 0.7, ticks: [73.4, 79.4, 85.4, 91.4] } }),
    [`5-tagline-${name}.svg`]: logo({ theme, box: [0, 4, 577, 147], arrow: { tip: ARROW.tip }, tagline: true }),
    [`mark-${name}.svg`]: logo({ theme, box: MARK, mark: true }),
  });
}

fs.mkdirSync(path.join(ROOT, "public/logo"), { recursive: true });
for (const [file, svg] of Object.entries(files)) {
  fs.writeFileSync(path.join(ROOT, file), svg);
  console.log(file.padEnd(40), `${svg.length} bytes`);
}
const appleIcon = await sharp(await png(icon(0), 180)).flatten({ background: NAVY }).png({ compressionLevel: 9 }).toBuffer();
fs.writeFileSync(path.join(ROOT, "app/apple-icon.png"), appleIcon);
const favicon = ico([{ size: 16, data: await png(icon(14), 16) }, { size: 32, data: await png(icon(14), 32) }]);
fs.writeFileSync(path.join(ROOT, "app/favicon.ico"), favicon);
console.log("app/apple-icon.png".padEnd(40), `${appleIcon.length} bytes`);
console.log("app/favicon.ico".padEnd(40), `${favicon.length} bytes`);

const at = process.argv.indexOf("--variations");
if (at > 0) {
  const dir = process.argv[at + 1];
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, svg] of Object.entries(variations)) fs.writeFileSync(path.join(dir, file), svg);
  console.log(`${Object.keys(variations).length} variations in ${dir}`);
}
