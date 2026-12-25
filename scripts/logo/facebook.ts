// bun scripts/logo/facebook.ts — self-contained SVG masters and matching PNGs.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { SITE_LICENCE } from "../../lib/licence";

const root = resolve(import.meta.dirname, "../..");
const out = resolve(root, "dist/dykkepedia-facebook");
mkdirSync(`${out}/svg`, { recursive: true });

function inside(file: string) {
  const svg = readFileSync(resolve(root, "public", file + ".svg"), "utf8");
  return svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"));
}
const logo = inside("logo/dykkepedia-logo-short-on-dark");
const mark = inside("logo/dykkepedia-mark-on-dark");
const contours = inside("dybdekurver");

async function save(name: string, width: number, height: number, art: string, scale = 1) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">
<title>Dykkepedia</title>
${art.replaceAll("<use href=", "<use xlink:href=")}
</svg>\n`;
  writeFileSync(`${out}/svg/${name}.svg`, svg);
  await sharp(Buffer.from(svg)).png().toFile(`${out}/${name}.png`);
}

function group(transform: string, art: string) {
  return `<g transform="${transform}">${art}</g>\n`;
}
function repeat(count: number, draw: (i: number) => string) {
  return Array.from({ length: count }, (_, i) => draw(i)).join("");
}
function breath(x: number, y: number, scale: number) {
  return group(`translate(${x} ${y}) scale(${scale})`, `<g fill="#bbffff" fill-opacity=".32" stroke="#dcffff" stroke-width="1.2">
    <circle r="1.35"/><circle cx="-1.5" cy="-7" r="2.2"/><circle cx="1" cy="-16" r="1.6"/>
    <circle cx="-3" cy="-25" r="3.6"/><circle cx="-10" cy="-39" r="5"/><circle cx="1" cy="-46" r="2.1"/>
  </g>`);
}

function wordmark(cx: number, cy: number, width: number) {
  return group(`translate(${cx} ${cy}) scale(${width / 577}) translate(-290 -42)`, logo + breath(108, 28, 1));
}

// A listing coastal steamer, seen from the port side.
const steamer = `<g id="wreck" transform="rotate(9 240 160)">
  <g fill="none" stroke="#063453" stroke-width="2">
    <path d="M6 127L133 5 258 115 381 18 475 124M50 132L133 16 174 135M137 14L382 27 435 121"/>
    <path stroke-width="5" d="M133 0V137M381 11V135M110 28H151M364 38H394"/>
    <path stroke-width="3" d="M9 134V102L81 117V148M26 106V140M45 110V141M63 113V142M297 123V97H360V130M317 97V121M339 97V132"/>
  </g>
  <path fill="#073552" d="M195 151V98H217V67H272V77H314V121H401V99H434V111H468V190Z"/>
  <path fill="#092b4c" d="M274 100L284 28H312L305 91Z"/>
  <path fill="#276074" d="M274 100L284 28H290L282 100Z"/>
  <path fill="#082946" d="M280 26H315V33H280ZM208 66H280V71H208ZM185 96H325V101H185Z"/>
  <path fill="#14556b" d="M196 101H228V136H196ZM217 71H238V96H217Z"/>
  <path fill="#051e3f" d="M221 75H232V86H221Z"/>
  <path fill="#278395" d="M243 75h9v11h-9zM256 75h9v11h-9zM271 82h13v9h-13z"/>
  <path fill="#051e3f" d="${repeat(8, i => `M${202 + 14 * i} 105h8v10h-8z`)}"/>
  <path fill="#062344" d="M0 115L100 136 164 131 175 139 181 131 312 121 342 128 364 119 487 107Q486 146 457 161L420 220 116 257 63 232Q46 170 0 115Z"/>
  <path fill="#0b415b" d="M0 115L100 136 118 257 63 232Q46 170 0 115Z"/>
  <path fill="#167088" d="M0 115L18 122Q63 174 76 222L63 232Q46 170 0 115Z"/>
  <path stroke="#428994" stroke-width="3" fill="none" d="M0 115L100 136 164 131M180 131L312 121M364 119L487 107"/>
  <path fill="none" stroke="#11334e" stroke-width="3" d="M110 206L193 198M213 195L358 179M135 179L289 164M355 158L430 152"/>
  <path fill="#051c3c" d="M42 145q15 -7 21 7t-12 9Z"/>
  <path fill="#0c3550" d="M197 215l5 -22 24 -6 15 13 -5 14 7 14 -56 1ZM302 167l14 -8 32 5 -7 20 -32 -1Z"/>
  <g fill="#15506a">${repeat(14, i => `<circle cx="${124 + i * 17}" cy="${150 - i * 1.49}" r="3.8"/>`)}</g>
  <path fill="#051b36" d="M51 153L58 149 76 175 95 174 84 180 76 190 58 182 51 168 68 176Z"/>
</g>`;

// Water, light shafts and broken reflections at the surface.
function ocean(w: number, h: number, random: () => number) {
  const rays = repeat(35, () => {
    const x = Math.floor(w * random());
    const spread = Math.round((x - w * .58) * .74 - h * .23);
    const width = Math.floor(w * .085 * random() ** 2) + 3;
    return `<path opacity=".${10 + Math.floor(random() * 78)}" d="M${x} 0h${width}l${spread + width} ${h}h-${width * 2}Z"/>`;
  });
  const ripples = repeat(190, () => {
    const x = Math.floor(w * random());
    const y = Math.floor(h * .15 * random() ** 2);
    return group(`translate(${x} ${y}) scale(${(.15 + random()).toFixed(2)} ${(.1 + random()).toFixed(2)})`,
      `<path opacity="${(.38 * random()).toFixed(2)}" d="M-86 1Q-57 1 -42 -2T3 -2L37 0 78 -1Q40 4 6 2T-86 1"/>`);
  });
  const dust = repeat(320, () => `<circle cx="${Math.floor(w * random())}" cy="${Math.floor(h * random())}" r="${(.3 + random() ** 3 * 1.8).toFixed(1)}"/>`);
  return `<defs>
    <linearGradient id="sea" x2="0" y2="1">
      <stop stop-color="#3ddbcf"/><stop offset=".17" stop-color="#057f99"/>
      <stop offset=".45" stop-color="#02416c"/><stop offset=".76" stop-color="#076388"/>
      <stop offset="1" stop-color="#001947"/>
    </linearGradient>
    <radialGradient id="light"><stop stop-color="#61ffe6" stop-opacity=".64"/><stop offset="1" stop-color="#16cbc5" stop-opacity="0"/></radialGradient>
    <linearGradient id="sun" x2="0" y2="1"><stop stop-color="#b7ffff" stop-opacity=".38"/><stop offset=".7" stop-color="#9dfff4" stop-opacity="0"/></linearGradient>
    <linearGradient id="torch" x2="1" y2="0"><stop stop-color="#acfff6" stop-opacity="0"/><stop offset="1" stop-color="#ffffcf"/></linearGradient>
    <path id="fish" d="M-37 -2Q-31 -8 -19 -9L-12 -14 -7 -10 5 -8 12 -10 12 -6 24 -2 35 -9 33 -1 36 7 24 1 12 4 7 8 5 5 -10 6 -15 10 -17 6Q-33 5 -37 -2Z"/>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#sea)"/>
  <ellipse cx="${w * .59}" cy="0" rx="${w * .5}" ry="${h * .26}" fill="url(#light)"/>
  <ellipse cx="${w * .58}" cy="${h * .79}" rx="${w * .42}" ry="${h * .28}" fill="url(#light)"/>
  <g fill="url(#sun)">${rays}</g><g fill="#bffff4">${ripples}</g>
  <g fill="#cdfaff" opacity=".32">${dust}</g>\n`;
}

function shoal(random: () => number, count: number, colour: string) {
  return `<g fill="${colour}">${repeat(count, () => {
    const x = Math.floor(random() * 340);
    const y = Math.floor((random() - .5) * (180 - x * .35) - x * .23);
    const size = (.15 + random() ** 2 * .6).toFixed(2);
    return `<use href="#fish" transform="translate(${x} ${y}) rotate(${Math.floor(random() * 21) - 19}) scale(${size})"/>`;
  })}</g>`;
}

// Looking back towards the wreck, with the lamp aimed down at the hull.
const diver = `<g transform="rotate(-20)">
  <path fill="url(#torch)" d="M-4 22L-251 -49V31L-4 25Z"/>
  <g fill="#031e3c">
    <path d="M24 5Q29 -6 42 -5L78 0 101 -24 137 -14 149 -17 180 -5 180 -1 148 -5 130 -5 105 -12 90 11 114 7 147 22 160 23 193 43 167 36 135 26 114 19 78 24 53 21 35 13 22 24 1 26 1 20 17 17Z"/>
    <path d="M30 1Q26 -14 41 -19L77 -15 79 -6 41 -8Z"/>
    <rect x="36" y="-18" width="47" height="13" rx="6" fill="#f2a45a"/>
    <path d="M45 -19H50V-4H45ZM69 -18H74V-3H69Z"/>
    <circle cx="16" cy="-1" r="11"/><path d="M6 -4H26L29 10H12L10 6H4ZM-6 17H0V28H-6Z"/>
  </g>
  <path fill="none" stroke="#031e3c" stroke-width="3" d="M9 7Q19 25 36 3T30 -13"/>
  <path fill="#6edada" d="M5 -5H14L11 0H5Z"/>
</g>` + breath(5, 4, .55) + breath(0, -26, .85);

// Broad, folded blades of kelp in the foreground.
function kelp(x: number, y: number, size: number, colour: string) {
  const blades = [
    "M0 0C-5 -89 -98 -89 -76 -202C-64 -139 -33 -159 -23 -94S1 -46 0 0",
    "M0 0C-23 -121 59 -134 14 -239C77 -168 21 -159 27 -108S-1 -71 0 0",
    "M0 0C21 -90 100 -101 66 -160C139 -96 46 -96 46 -60S11 -43 0 0",
    "M0 0C-13 -81 -123 -63 -127 -144C-113 -101 -51 -132 -42 -86S2 -60 0 0",
    "M0 0C15 -107 -70 -138 -38 -267C-40 -216 5 -210 -9 -156S35 -74 0 0",
  ];
  return group(`translate(${x} ${y}) scale(${size} ${Math.abs(size)})`,
    `<path fill="${colour}" d="${blades.join("Z")}Z"/>`);
}

function scene(w: number, h: number) {
  // Keep illustration details fixed across re-exports.
  let seed = 2008;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const tall = h > w;
  const bottom = tall ? Math.round(h * .83) : h;
  const world = tall ? "translate(-236 " + (bottom - 792) + ") scale(1.1)" : "";
  return ocean(w, h, random)
    + group(tall ? "translate(119 398) scale(1.3)" : "translate(203 222)", shoal(random, 17, "#095372"))
    + group(tall ? `translate(982 ${Math.round(h * .29)}) scale(-1 1)` : "translate(1556 310) scale(-1.1 1.1)", shoal(random, 24, "#032f54"))
    + group(world, `<path fill="#074469" d="M0 323L106 418 179 425 324 546 498 568 695 635 865 599 1006 590 1096 554 1238 527 1354 421 1498 388 1640 242V730H0Z"/>
      <path fill="#073759" d="M0 395L149 465 321 566 571 596 795 659 928 631 1098 606 1250 533 1368 518 1490 422 1640 371V720H0Z"/>
      ${group("translate(306 391) scale(1.04)", steamer)}
      ${group("translate(960 511) scale(.91)", diver)}
      ${group("translate(658 576) scale(.55)", shoal(random, 9, "#074266"))}
      <path fill="#062643" d="M0 345L90 407 186 488 212 531 337 582 392 594 511 603 547 614 646 617 688 639 840 662 928 649 1154 603 1195 561 1294 546 1388 457 1457 451 1640 371V745H0Z"/>
      ${kelp(139, 580, -1.39, "#052944")}${kelp(1496, 543, .9, "#052944")}
      ${kelp(1275, 662, .71, "#04213e")}${kelp(368, 685, -.54, "#04213e")}
      <path fill="#031937" d="M0 420L161 492 206 548 292 564 375 645 437 639 534 683 672 681 817 710 953 682 1063 670 1144 633 1245 629 1316 570 1379 562 1456 500 1640 417V1100H0Z"/>
      <path fill="#082d4c" d="M161 492L206 548 292 564 375 645 299 601 232 601 195 559ZM1063 670L1144 633 1245 629 1167 647ZM1316 570L1379 562 1456 500 1404 570 1345 577 1314 596 1245 629Z"/>
      ${kelp(20, 589, 1.97, "#021631")}${kelp(232, 659, .89, "#021631")}
      ${kelp(1452, 661, -1.28, "#021631")}${kelp(1629, 624, -2.13, "#021631")}
      ${kelp(1071, 725, -.45, "#021631")}${kelp(489, 733, .34, "#021631")}`)
    + (tall ? `<rect y="${bottom}" width="${w}" height="${h - bottom}" fill="#031937"/>` : "");
}

// Outline the address so the posters need no installed font.
function address(y: number) {
  const strokes: Record<string, string> = {
    D: "M0 0H5C19 0 19 20 5 20H0Z",
    Y: "M0 0L7 10 14 0M7 10V20",
    K: "M0 0V20M14 0L0 13M6 8L15 20",
    E: "M13 0H0V20H13M0 10H11",
    P: "M0 20V0H8C16 0 16 11 8 11H0",
    I: "M7 0V20",
    A: "M0 20L7 0 14 20M3 13H11",
    ".": "M7 19V20",
    C: "M14 3C9 -3 0 -1 0 10S9 23 14 17",
    O: "M0 10C0 -4 15 -4 15 10S0 24 0 10Z",
    M: "M0 20V0L8 13 16 0V20",
  };
  const letters = Array.from("DYKKEPEDIA.COM", (letter, i) =>
    `<path transform="translate(${i * 25} 0)" d="${strokes[letter]}"/>`).join("");
  return group(`translate(319 ${y}) scale(1.3)`,
    `<g fill="none" stroke="#a9e8f0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${letters}</g>`);
}

const cover = scene(1640, 720);
const title = wordmark(820, 291, 934);
await save("cover", 1640, 720, cover + title);
await save("post", 1080, 1350, scene(1080, 1350) + wordmark(540, 565, 930) + address(1210));
await save("story", 1080, 1920, scene(1080, 1920) + wordmark(540, 824, 930) + address(1630));

const navy = '<rect width="100%" height="100%" fill="#001947"/>';
function chart(transform: string) {
  return group(transform, `<g fill="none" stroke="#286591" stroke-linecap="round" stroke-linejoin="round">${contours}</g>`);
}
await save("profile", 240, 240, navy + chart("translate(-169 -61)") +
  group("translate(19 75) scale(1.11)", mark + breath(108, 28, 1.2)), 5);
await save("cover-chart", 1640, 720, navy + chart("scale(2.28)") + wordmark(820, 350, 1000));
for (const theme of ["light", "dark"]) {
  await save("logo-on-" + theme, 581, 95, inside("logo/dykkepedia-logo-short-on-" + theme), 4);
}

// Optional public screenshots at 2x. Embed only the visible crop.
const captures = process.argv[2];
if (captures) {
  async function panel(name: string, width: number, height: number) {
    const pixels = await sharp(resolve(captures, name + ".png"))
      .extract({ left: 0, top: 114, width, height }).png().toBuffer();
    return (x: number, y: number, w: number, degrees = 0) => {
      const h = Math.round(w * height / width);
      return group(`translate(${x} ${y}) rotate(${degrees} ${w / 2} ${h / 2})`, `
        <clipPath id="${name}"><rect width="${w}" height="${h}" rx="15"/></clipPath>
        <rect x="-6" y="4" width="${w + 12}" height="${h + 12}" rx="21" fill="#000d2d" opacity=".55"/>
        <rect x="-5" y="-5" width="${w + 10}" height="${h + 10}" rx="20" fill="#fff"/>
        <image clip-path="url(#${name})" width="${w}" height="${h}" preserveAspectRatio="none" xlink:href="data:image/png;base64,${pixels.toString("base64")}"/>`);
    };
  }

  const baseMap = await panel("map", 1700, 1146);
  function map(x: number, y: number, w: number) {
    const bottom = y + Math.round(w * 1146 / 1700);
    return baseMap(x, y, w) + `<rect x="${x - 5}" y="${bottom + 2}" width="${w + 10}" height="31" rx="5" fill="#fff"/>
      <text x="${x + w / 2}" y="${bottom + 22}" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#001947">© OpenStreetMap · openstreetmap.org/copyright</text>`;
  }
  const plura = await panel("plura", 870, 735);
  const spring = await panel("spring", 870, 688);
  await save("cover-pages", 1640, 720, navy + chart("scale(2.28)") +
    wordmark(820, 153, 707) + plura(180, 286, 364, -4) + spring(1096, 296, 364, 4) +
    map(575, 253, 490));
  await save("post-pages", 1080, 1350, navy + chart("translate(-730 0) scale(3.75)") +
    wordmark(540, 126, 830) + map(130, 225, 820) +
    plura(54, 854, 470, -2) + spring(556, 868, 470, 2));
  writeFileSync(`${out}/kilder.txt`, `Skjermbilder i cover-pages og post-pages

Utsnitt fra Dykkepedia, satt sammen for Facebook.
Plura – foto av Øystein Røimål – https://dykkepedia.com/wiki/Plura
D/S Spring – foto av Øyvind Brevik – https://dykkepedia.com/wiki/Spring
Se historikken på hver side for bidragsytere.
Wikiinnhold – ${SITE_LICENCE.short} med mindre annet er oppgitt.
${SITE_LICENCE.url}

Kart fra https://dykkepedia.com/
Kartdata © OpenStreetMap-bidragsyterne (ODbL)
https://www.openstreetmap.org/copyright
`);
}
