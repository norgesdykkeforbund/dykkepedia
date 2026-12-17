/**
 * Turn free-text Dykkepedia infobox values into structured data.
 *
 * Every normaliser keeps the raw value next to what it parsed, and returns
 * null rather than guessing when nothing recognisable is present.
 */
import { type CmasLevel, sortLevels } from "@/lib/cmas";
import type { Access, Contact, DepthRange, EntryKind, GasInfo, LevelInfo, PageKind, Tag, WreckFacts } from "@/lib/content/types";
import { inlineText, parseInline } from "../wikitext/inline";

/** Plain text of a wikitext value: links reduced to labels, markup removed. */
export function plainText(value: string | undefined | null): string {
  if (!value) return "";
  const normalized = value.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "");
  return inlineText(parseInline(normalized, { nowiki: [] }));
}

export function normalizeKey(value: string) {
  return value.toLocaleLowerCase("nb-NO").replaceAll("_", " ").replace(/\s+/g, " ").trim();
}

export function classifyInfobox(type: string | null): PageKind {
  if (!type) return "article";
  if (type.includes("dykkested")) return "dive_site";
  if (type.includes("vrak")) return "wreck";
  if (type.includes("klubb")) return "club";
  if (type.includes("butikk")) return "shop";
  return "article";
}

/* Coordinates -------------------------------------------------------------- */

export function parseCoordinates(value: string | undefined | null): { lat: number; lon: number } | null {
  if (!value) return null;
  const text = value.replace(/\s+/g, " ").trim();

  // Decimal degrees: "60.392691, 5.255070" or "60.39 5.25".
  const decimal = text.match(/(-?\d{1,2}\.\d+)\s*[,;/ ]\s*(-?\d{1,3}\.\d+)/);
  if (decimal) {
    const point = { lat: Number(decimal[1]), lon: Number(decimal[2]) };
    if (validCoordinates(point.lat, point.lon)) return point;
  }

  // Decimal with hemisphere letters: "60.39 N, 5.25 E".
  const directional = text.match(/(\d{1,2}(?:\.\d+)?)\s*([NS])\s*[, ]\s*(\d{1,3}(?:\.\d+)?)\s*([EWØV])/i);
  if (directional) {
    const lat = Number(directional[1]) * (directional[2].toUpperCase() === "S" ? -1 : 1);
    const lon = Number(directional[3]) * (/[WV]/i.test(directional[4]) ? -1 : 1);
    if (validCoordinates(lat, lon)) return { lat, lon };
  }

  return parseDegreesMinutes(text);
}

/**
 * Degrees/minutes(/seconds) in the forms the archive uses:
 * "N 58 39.570 E 9 11.285", "62° 43.455', 6° 58.923'", "N64º24'10\" - Ø10º26'32\"",
 * "ca 67°52'N, 014°28'Ø".
 */
function parseDegreesMinutes(text: string): { lat: number; lon: number } | null {
  const part = String.raw`([NSØEWV])?\s*(\d{1,3})\s*[°º ]\s*(\d{1,2}(?:[.,]\d+)?)?\s*['′]?\s*(\d{1,2}(?:[.,]\d+)?)?\s*["″]?\s*([NSØEWV])?`;
  const match = text.match(new RegExp(`${part}\\s*[,;/-]?\\s*${part}`, "i"));
  if (!match) return null;
  const toDecimal = (deg?: string, min?: string, sec?: string) =>
    Number(deg) + Number((min ?? "0").replace(",", ".")) / 60 + Number((sec ?? "0").replace(",", ".")) / 3600;
  const latHemisphere = (match[1] ?? match[5] ?? "N").toUpperCase();
  const lonHemisphere = (match[6] ?? match[10] ?? "E").toUpperCase();
  if (!/[NS]/.test(latHemisphere) || !/[ØEWV]/.test(lonHemisphere)) return null;
  if (!match[3] && !match[8]) return null; // require minutes, or this is just two numbers
  const minutesValid = [match[3], match[8]].every((m) => m === undefined || Number(m.replace(",", ".")) < 60);
  if (!minutesValid) return null;
  const lat = toDecimal(match[2], match[3], match[4]) * (latHemisphere === "S" ? -1 : 1);
  const lon = toDecimal(match[7], match[8], match[9]) * (/[WV]/.test(lonHemisphere) ? -1 : 1);
  return validCoordinates(lat, lon) ? { lat: round(lat, 6), lon: round(lon, 6) } : null;
}

export function validCoordinates(lat: number, lon: number) {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && !(lat === 0 && lon === 0);
}

/* Certification level ----------------------------------------------------- */

const LEVEL_CATEGORY: Record<string, CmasLevel> = {
  "nivå 1": "1",
  "nivå 2": "2",
  "nivå 3": "3",
  "nivå junior": "junior",
  "nivå trimix": "trimix",
  trimix: "trimix",
  grottedykk: "cave",
  grottedykking: "cave",
};

export function parseLevelText(value: string): CmasLevel[] {
  const text = normalizeKey(value);
  if (!text || /^(ukjent|\?|-)$/.test(text)) return [];
  const levels: CmasLevel[] = [];
  if (/\balle\b|\ball\b/.test(text)) levels.push("1", "2", "3");
  if (/junior/.test(text)) levels.push("junior");
  for (const digit of text.match(/(?<![\d.])[123](?![\d.])/g) ?? []) levels.push(digit as CmasLevel);
  if (/\b(owd?|open water|grunnkurs|nybegynner)\b/.test(text)) levels.push("1");
  if (/\b(aowd?|avansert|advanced|videregående)\b/.test(text)) levels.push("2");
  if (/trimix|teknisk|\btec\b|deko/.test(text)) levels.push("trimix");
  if (/\bcave\b|grotte|\bhule/.test(text)) levels.push("cave");
  return sortLevels(levels);
}

export function parseLevel(value: string | undefined, categories: string[]): LevelInfo | null {
  const raw = plainText(value) || null;
  const fromInfobox = raw ? parseLevelText(raw) : [];
  const fromCategories = sortLevels(
    categories.map((category) => LEVEL_CATEGORY[normalizeKey(category)]).filter((level): level is CmasLevel => Boolean(level))
  );
  const levels = sortLevels([...fromInfobox, ...fromCategories]);
  if (levels.length === 0) return raw ? { levels: [], min: null, raw, conflict: false } : null;
  const conflict =
    fromInfobox.length > 0 && fromCategories.length > 0 && fromInfobox.join(",") !== fromCategories.join(",");
  return { levels, min: levels[0], raw, conflict };
}

/* Depth --------------------------------------------------------------------- */

export function parseDepth(value: string | undefined, kind: EntryKind | PageKind): DepthRange | null {
  const raw = plainText(value);
  if (!raw) return null;
  const text = raw.toLocaleLowerCase("nb-NO").replace(/(\d),(\d)/g, "$1.$2");
  const numbers = [...text.matchAll(/\d+(?:\.\d+)?/g)].map((m) => ({ value: Number(m[0]), index: m.index ?? 0 })).filter((n) => n.value <= 700);
  const openWords = /så dypt|forbi|dypere|og mer|og dypere|ubegrenset|bunnløst/.test(text);

  if (numbers.length === 0) {
    if (/^(ukjent|\?|-)$/.test(text)) return null;
    return { min: null, max: null, open: openWords, raw };
  }

  const range = text.match(/(\d+(?:\.\d+)?)\s*(?:m(?:eter)?\.?)?\s*(?:-|–|—|til|to)\s*(\d+(?:\.\d+)?)/);
  // Do not turn a distance from land or one of several different depth
  // ranges into an asserted maximum. Keep the original text on the page.
  if ((!range && numbers.length > 1) || (!range && /^\d+\s*[-–—]/.test(text)) ||
      (range && numbers.slice(2).some(n => n.value < Math.min(+range[1], +range[2]) || n.value > Math.max(+range[1], +range[2])))) {
    return { min: null, max: null, open: false, raw };
  }
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    const after = text.slice((range.index ?? 0) + range[0].length);
    return {
      min: Math.min(a, b),
      max: Math.max(a, b),
      open: openWords || /^\s*(?:m(?:eter)?)?\s*\+/.test(after),
      raw,
    };
  }

  const first = numbers[0];
  const before = text.slice(0, first.index);
  const after = text.slice(first.index + String(first.value).length);
  const open = openWords || /^\s*(?:m(?:eter)?)?\s*\+/.test(after) || /\bover\b|\bmer enn\b/.test(before);
  const upperBound = /(?:ned )?til\s*$|maks|max|opptil|opp til|under\s*$|grunnere enn/.test(before);

  // A wreck "på 20 m" lies at that depth; a site "30 meter" goes down to it.
  if (kind === "wreck" && !upperBound) return { min: first.value, max: first.value, open, raw };
  return { min: null, max: first.value, open, raw };
}

/* Access -------------------------------------------------------------------- */

const BOAT_ONLY = /må ha båt|båt (?:er )?nødvendig|nødvendig med båt|trenger båt|krever båt|kun (?:fra |med )?båt|bare (?:fra |med )?båt|^(?:fra |med |via )?båt(?:dykk)?\.?$|tilkomst med båt|båt og (?:pent|fint|godt) vær|^pent og båt/;
const SHORE = /land|bil|strand|kai|brygge|svøm|gangavstand|parkering|\bvei|\bveg|fjæra|svaberg|trapp|stige|gå |gå$|lett|enkel|\bgod\b|grei/;

export function parseAccess(value: string | undefined, categories: string[]): Access | null {
  const raw = plainText(value);
  const boatRampCategory = categories.some((category) => normalizeKey(category) === "båtrampe");
  if (!raw) return null;
  const text = raw.toLocaleLowerCase("nb-NO");
  if (/^(ukjent|\?|-)$/.test(text)) return null;
  const boatOnly = BOAT_ONLY.test(text) && !/land|bil|strand|kai|brygge/.test(text);
  const boat = /båt/.test(text) || boatRampCategory;
  const shore = !boatOnly && SHORE.test(text);
  if (!boat && !shore) return { shore: false, boat: false, raw };
  return { shore, boat, raw };
}

/* Lists, numbers and contact ----------------------------------------------- */

export function parseList(value: string | undefined): string[] {
  const text = plainText(value);
  if (!text) return [];
  const seen = new Set<string>();
  return text
    .split(/[,;\n•]|\s+og\s+|\s+\+\s+/)
    .map((item) => item.replace(/^[\s.-]+|[\s.]+$/g, ""))
    .filter((item) => item.length > 1 && item.length < 60)
    .map((item) => item[0].toLocaleUpperCase("nb-NO") + item.slice(1))
    .filter((item) => {
      const key = item.toLocaleLowerCase("nb-NO");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function parseMeters(value: string | undefined): number | null {
  const text = plainText(value).replace(/(\d)\s(?=\d{3}\b)/g, "$1");
  const match = text.match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  const number = Number(match[1].replace(",", "."));
  return Number.isFinite(number) && number > 0 && number < 1000 ? number : null;
}

export function parseYear(value: string | undefined): number | null {
  const match = plainText(value).match(/\b(1[5-9]\d\d|20[0-2]\d)\b/);
  return match ? Number(match[1]) : null;
}

export function parseWreck(fields: Record<string, string>): WreckFacts {
  return {
    vesselType: plainText(fields.type) || null,
    built: parseYear(fields.bygget),
    sunk: plainText(fields.forlis) || null,
    sunkYear: parseYear(fields.forlis),
    lengthM: parseMeters(fields.lengde),
    beamM: parseMeters(fields.bredde),
    draughtM: parseMeters(fields.dybde),
    tonnage: plainText(fields.tonnasje) || null,
  };
}

function yes(value: string | undefined) {
  const text = plainText(value).toLocaleLowerCase("nb-NO");
  if (!text) return false;
  return !/^(?:nei|no|ikke|0|ukjent|kommer|planlagt)\b|^-$/.test(text);
}

const GAS_LABEL = { luft: "Luft", nitrox: "Nitrox", trimix: "Trimix", argon: "Argon", conti: "Conti" };

export function parseGas(fields: Record<string, string>, categories: string[]): GasInfo | null {
  const keys = ["luft", "nitrox", "trimix", "argon", "conti", "luftbank", "nitroxbank", "gassmerknader"];
  const gasCategory = categories.some((category) => normalizeKey(category) === "gassfylling");
  if (!gasCategory && !keys.some((key) => fields[key])) return null;
  // A gas field that says more than yes or no ("60kr pr fylling", "200/300 bar") keeps its words in the notes.
  const remarks = Object.entries(GAS_LABEL).map(([key, label]) => {
    const text = plainText(fields[key]);
    return text && !/^(ja|jepp|yes|x|1|nei|no|ikke|-|0|ukjent)\.?$/i.test(text) ? `${label}: ${text}` : "";
  });
  const notes = [plainText(fields.gassmerknader), ...remarks, fields.luftbank ? `Luftbank: ${plainText(fields.luftbank)}` : "", fields.nitroxbank ? `Nitroxbank: ${plainText(fields.nitroxbank)}` : ""]
    .filter(Boolean)
    .join(". ");
  return {
    air: yes(fields.luft) || (gasCategory && !fields.luft),
    nitrox: yes(fields.nitrox),
    trimix: yes(fields.trimix),
    argon: yes(fields.argon),
    continuous: yes(fields.conti),
    notes: notes || null,
  };
}

export function parseContact(fields: Record<string, string>): Contact {
  return {
    website: parseUrl(fields.www),
    facebook: parseUrl(fields.facebook, "https://www.facebook.com/"),
    phone: plainText(fields.tlf) || null,
    email: parseEmail(fields.epost),
    visitAddress: plainText(fields.besokadresse) || null,
    postAddress: plainText(fields.postadresse) || null,
    orgNumber: plainText(fields.orgnr).replace(/\s+/g, " ") || null,
  };
}

export function parseUrl(value: string | undefined, base?: string): string | null {
  if (!value) return null;
  const bracketed = value.match(/\[(https?:\/\/[^\s\]]+)/i)?.[1];
  const plain = plainText(value);
  const text = bracketed ?? plain.split(/\s/)[0] ?? "";
  if (!text || /^(nei|ingen|-)$/i.test(text)) return null;
  let candidate = text;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^www\.|\.[a-z]{2,}(\/|$)/i.test(candidate)) candidate = `https://${candidate}`;
    else if (base && candidate === plain && /^[\w.-]+$/.test(candidate)) candidate = `${base}${candidate}`;
    else return null;
  }
  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function parseEmail(value: string | undefined): string | null {
  const match = (value ?? "").match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/);
  return match ? match[0] : null;
}

/* Tags ---------------------------------------------------------------------- */

const TAG_CATEGORY: Record<string, Tag> = {
  gassfylling: "gas",
  overnatting: "lodging",
  båtrampe: "boat_ramp",
  ferskvann: "freshwater",
  høydedykking: "altitude",
  strøm: "current",
  grottedykk: "cave",
  grottedykking: "cave",
  dykkeforbud: "diving_banned",
  "ikke funnet": "not_found",
  "ikke dykkbart": "not_diveable",
  nedlagt: "closed",
  utlandet: "abroad",
  barn: "kids",
  webcam: "webcam",
  nettbutikk: "webshop",
};

/** Countries and continents used as categories for sites outside Norway. */
const ABROAD = new Set(["afrika", "asia", "europa", "nord-amerika", "sør-amerika", "oseania", "egypt", "filippinene", "frankrike", "kroatia", "malaysia", "mexico", "spania", "sør-korea", "kapp verde"]);

export function deriveTags(kind: PageKind, categories: string[], gas: GasInfo | null, texts: Array<string | undefined> = []): Tag[] {
  const tags = new Set<Tag>();
  const text = texts.map((value) => plainText(value).toLocaleLowerCase("nb-NO")).join(" ");
  if (/dykke(?:r)?forbud|dykking (?:er )?forbudt/.test(text)) tags.add("diving_banned");
  if (/ikke dykkbar/.test(text)) tags.add("not_diveable");
  for (const category of categories) {
    const key = normalizeKey(category);
    const tag = TAG_CATEGORY[key];
    if (tag) tags.add(tag);
    if (ABROAD.has(key)) tags.add("abroad");
    if (key === "trimix" && (kind === "club" || kind === "shop")) tags.add("trimix_gas");
  }
  if (gas) {
    tags.add("gas");
    if (gas.nitrox) tags.add("nitrox");
    if (gas.trimix) tags.add("trimix_gas");
  }
  return [...tags].sort();
}

/* Excerpts ------------------------------------------------------------------- */

export function makeExcerpt(paragraphs: string[], max = 200): string | null {
  const text = paragraphs.find((paragraph) => paragraph.length > 40) ?? paragraphs[0];
  if (!text) return null;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).replace(/[,;:\s]+$/, "")}…`;
}

function round(value: number, digits: number) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
