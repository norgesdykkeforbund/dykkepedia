/**
 * How much of each page's text on the old wiki the site's version still says
 * (docs/wiki-coverage.md).
 *
 *   bun scripts/wiki/coverage.ts                  summary, classes and the pages under 90 %
 *   bun scripts/wiki/coverage.ts --all            every page
 *   bun scripts/wiki/coverage.ts --page Kongstind  one page's missing fragments
 *   bun scripts/wiki/coverage.ts --json out.json  every missing fragment, classified
 *   DOCS=other/docs.json bun scripts/wiki/coverage.ts   measure another docs.json
 *
 * Old text: each main page's newest revision on the old wiki
 * (data/dykkepedia-com/revisions.jsonl), else `pages.raw_text` in the
 * archive database. Its readable text is what a reader saw: body text,
 * headings, image and gallery captions, alt texts, table cells, footnotes,
 * preformatted and nowiki text, labels of points on maps, and the values
 * of every template parameter (infobox values included). Markup is left
 * out: template and parameter names, table and list syntax, attributes,
 * categories, magic words, comments, file names, link targets and URLs,
 * video ids, widgets (weather, moon, page lists), and infobox values the
 * site keeps in another form (coordinates, yes/no gas fields).
 *
 * Site text: `buildFromDoc` of content/docs.json, everything the document
 * holds: title, headings, text, lists, captions, alt texts, tables,
 * preformatted text, footnotes and every field (facts, notes, parking,
 * contact, opening hours, the raw level, depth and access values, life).
 *
 * Matching: words, lower-cased. An old word counts as kept when a run of
 * three words around it (or its whole piece of text, when that is shorter)
 * appears among the site's words, so moving text to another place on the
 * page is not a loss, and reformatting is not either.
 */
import { Database } from "bun:sqlite";
import fs from "node:fs";
import path from "node:path";
import type { EntryDetail } from "@/lib/content/types";
import type { Block, Inline } from "@/lib/doc/model";
import { type PageDoc, buildFromDoc } from "@/lib/doc/page-doc";
import { accessNote, depthNote, formatAccess, formatDepth } from "@/lib/format";
import { DIVE_FIELDS, HANDLED_FIELDS, LOSS_FIELDS, SHOWN_ELSEWHERE, VESSEL_FIELDS } from "@/lib/labels";
import { mediaKey, slugifyTitle } from "@/lib/utils";
import { parseCoordinates } from "./lib/content/normalize";
import { decodeEntities, findClosing, replaceTemplates, splitTopLevel } from "./lib/wikitext/scan";

const ROOT = process.cwd();
const DB_PATH = process.env.ARCHIVE_DB ?? path.join(ROOT, "data", "dykkepedia.sqlite");
const DOCS_PATH = process.env.DOCS ?? path.join(ROOT, "content", "docs.json");
const REVISIONS = path.join(ROOT, "data", "dykkepedia-com", "revisions.jsonl");

/* Readable text of wikitext ------------------------------------------------------ */

/** A piece of readable text and where it stood on the old page. */
export type Unit = {
  kind: string;
  text: string;
  /** For headings: nothing but other headings, templates or categories followed it. */
  empty?: boolean;
  /** For empty headings: a widget the site replaces (weather, moon, map) stood under it. */
  widget?: boolean;
  /** For images: the file the caption belongs to. */
  file?: string;
};

const FILE_NS = /^\s*:?\s*(?:fil|file|bilde|image)\s*:/i;
const CATEGORY_NS = /^\s*(?:kategori|category)\s*:/i;
const IMAGE_OPTION =
  /^(?:thumb|thumbnail|miniatyr|mini|frame|framed|ramme|innrammet|frameless|rammeløs|border|kantlinje|left|venstre|right|høyre|center|centre|sentrert|senter|midtstilt|none|ingen|upright.*|baseline|middle|sub|super|top|text-top|bottom|text-bottom|\d*\s*x?\s*\d+\s*px|(?:link|lenke|page|side|class|lang)\s*=.*)$/i;
const URL_RE = /(?:https?:\/\/|mailto:)[^\s<>[\]"{}|]+/gi;
const WIDGETS = /<(yr|moon|dpl|dynamicpagelist|inputbox|categorytree|rss|imagemap|timeline|sketchfab)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
/** Infobox fields the site keeps in another form; their words are not text. */
const GAS_FIELDS = new Set(["luft", "nitrox", "trimix", "argon", "conti"]);
/** Marks the place of something a reader sees that is not text (a picture, a video). */
const SHOWN = "\uE001";
const NOWIKI = "\uE000";
/** Marks the place of a widget the site replaces with its own (weather, moon, map, page lists). */
const WIDGET = "\uE002";

export function displayUrl(url: string) {
  if (url.startsWith("mailto:")) return url.slice(7);
  try {
    const parsed = new URL(url);
    const pathPart = parsed.pathname === "/" ? "" : parsed.pathname;
    const display = `${parsed.hostname.replace(/^www\./, "")}${pathPart}`;
    return display.length > 48 ? `${display.slice(0, 45)}…` : display;
  } catch {
    return url;
  }
}

/**
 * Lower-cased infobox template name → the parameters it showed. A value for
 * any other parameter (or a positional one) never reached the reader.
 */
export type InfoboxParams = Map<string, Set<string>>;

export function readableUnits(source: string, title: string, infoboxParams: InfoboxParams = new Map()): Unit[] {
  const units: Unit[] = [];
  const nowiki: string[] = [];
  let text = source.replace(/\r\n?/g, "\n").replace(/<!--[\s\S]*?(?:-->|$)/g, "");
  text = text.replace(/<nowiki\s*\/>/gi, "").replace(/<nowiki>([\s\S]*?)<\/nowiki>/gi, (_m, inner: string) => {
    nowiki.push(decodeEntities(inner));
    return `${NOWIKI}${nowiki.length - 1}${NOWIKI}`;
  });

  /** Inline wikitext → plain words; images, refs and templates inside go to their own units. */
  const inline = (value: string, kind: string): string => {
    let out = templates(value, kind);
    out = out.replace(/<ref\b([^>]*?)(?:\/>|>([\s\S]*?)<\/ref>)/gi, (_m, _attrs, body: string | undefined) => {
      if (body?.trim()) units.push({ kind: "ref", text: inline(body, "ref") });
      return "";
    });
    out = liftImages(out);
    out = out.replace(/<br\s*[\\/]?\s*>/gi, " ").replace(/<\/?[a-z][\w-]*\b[^>]*>/gi, "");
    out = links(out);
    out = out.replace(/\[((?:https?:\/\/|mailto:)[^\s\]]+)(?:\s+([^\]]*))?\]/gi, (_m, url: string, label?: string) => {
      const shown = (label ?? "").trim();
      return shown && shown !== displayUrl(url) && !/^(?:https?:\/\/|mailto:)/i.test(shown) ? shown : "";
    });
    out = out.replace(URL_RE, "");
    out = out.replace(/'{2,}/g, "").replace(/__[A-Z]+__/g, "");
    out = decodeEntities(out);
    return out.replace(new RegExp(`${NOWIKI}(\\d+)${NOWIKI}`, "g"), (_m, n: string) => nowiki[Number(n)] ?? "");
  };

  /** [[target|label]]trail → label + trail; categories and interlanguage links → nothing. */
  const links = (value: string): string => {
    let out = "";
    let i = 0;
    while (i < value.length) {
      const start = value.indexOf("[[", i);
      if (start < 0) {
        out += value.slice(i);
        break;
      }
      const end = findClosing(value, start, "[[", "]]");
      if (end < 0) {
        out += value.slice(i);
        break;
      }
      out += value.slice(i, start);
      const [rawTarget, ...labelParts] = splitTopLevel(value.slice(start + 2, end), "|");
      const target = rawTarget.trim();
      const label = labelParts.join("|").trim();
      if (CATEGORY_NS.test(target)) out += "";
      else if (target.startsWith(":") && CATEGORY_NS.test(target.slice(1))) out += links(label || target.slice(1).replace(CATEGORY_NS, ""));
      else if (/^[a-z]{2}:/.test(target) && !label) out += "";
      else {
        // As the site shows them: a user's name without "Bruker:", a Wikipedia page without "w:".
        const page = target
          .replace(/^:/, "")
          .replace(/^(?:media|w|wikipedia|wp|en|no|nb|nn|sv|da|de|bruker|user|brukerdiskusjon|user talk|diskusjon|talk|mal|template|hjelp|help|spesial|special|dykkepedia|project)\s*:/i, "");
        const [pagePart, fragment = ""] = page.split("#");
        out += links(label || pagePart || fragment);
      }
      i = end + 2;
    }
    return out;
  };

  /** Images inside a line: their caption and alt text are units; the image itself is something shown. */
  const liftImages = (value: string): string => {
    if (!/\[\[\s*:?\s*(?:fil|file|bilde|image)\s*:/i.test(value)) return value;
    let out = "";
    let i = 0;
    while (i < value.length) {
      const start = value.indexOf("[[", i);
      if (start < 0) {
        out += value.slice(i);
        break;
      }
      const end = findClosing(value, start, "[[", "]]");
      if (end < 0) {
        out += value.slice(i);
        break;
      }
      const inner = value.slice(start + 2, end);
      out += value.slice(i, start);
      if (FILE_NS.test(inner) && !inner.trim().startsWith(":")) {
        const [file, ...options] = splitTopLevel(inner, "|");
        let caption = "";
        for (const option of options) {
          const trimmed = option.trim();
          if (/^alt\s*=/i.test(trimmed)) units.push({ kind: "alt", text: inline(trimmed.replace(/^alt\s*=\s*/i, ""), "alt"), file: file.replace(FILE_NS, "").trim() });
          else if (trimmed && !IMAGE_OPTION.test(trimmed)) caption = trimmed;
        }
        if (caption) units.push({ kind: "caption", text: inline(caption, "caption"), file: file.replace(FILE_NS, "").trim() });
        out += SHOWN;
      } else {
        out += value.slice(start, end + 2);
      }
      i = end + 2;
    }
    return out;
  };

  /**
   * A map's markers: label, description and position. A map of one marker
   * that names only the page is the page's own position, which the site keeps.
   */
  const mapUnits = (lines: string[]) => {
    const points: Array<{ position: string; icon: string; label: string; text: string[] }> = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("|") || /^[a-z]+\s*=/.test(trimmed)) continue;
      const point = trimmed.match(/^(?:\(([^)]*)\)\s*)?(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*[,|~-]?\s*(.*)$/);
      if (point) {
        const [label = "", ...text] = point[4].split("~");
        points.push({ position: `${point[2]} ${point[3]}`, icon: point[1] ?? "", label: inline(label, "map point").trim(), text: text.map((part) => inline(part, "map point")) });
      } else if (points.length > 0) {
        const last = points[points.length - 1];
        if (!last.label) last.label = inline(trimmed, "map point");
        else last.text.push(inline(trimmed, "map point"));
      }
    }
    const titleWords = new Set(tokens(title).map((token) => token.word));
    const pageOnly = points.length === 1 && points[0].text.length === 0 && tokens(points[0].label).every((token) => titleWords.has(token.word));
    if (pageOnly) return;
    // An icon letter ("(P)") stands for the marker only when it has no name.
    for (const point of points) for (const text of [point.label || point.icon, point.position, ...point.text]) if (text.trim()) units.push({ kind: "map point", text });
  };

  const templates = (value: string, kind: string): string =>
    replaceTemplates(value, (inner) => {
      const parts = splitTopLevel(inner, "|");
      const name = (parts[0] ?? "").trim();
      const lower = name.toLowerCase().replace(/\s+/g, " ");
      if (/^#evp?:|^(youtube|vimeo)$/.test(lower)) return SHOWN;
      if (lower === "!") return "|";
      if (lower === "pagename" || lower === "fullpagename") return title;
      if (/^(#dpl|numberof|pagesincategory|kart)/.test(lower)) return WIDGET;
      if (/^(server|localurl|namespace|stubb|toc|clear|reflist)/.test(lower)) return "";
      if (lower.startsWith("#display_points")) {
        mapUnits([name.slice(name.indexOf(":") + 1), ...parts.slice(1)].join("\n").split(/[;\n]/));
        return WIDGET;
      }
      const infobox = /^info(?:boks|box)\b/.test(lower);
      const shownParams = infoboxParams.get(lower);
      for (const param of parts.slice(1)) {
        const eq = param.indexOf("=");
        const named = eq >= 0 && !param.slice(0, eq).includes("[[") && !param.slice(0, eq).includes("{{");
        const key = named ? param.slice(0, eq).trim().toLowerCase() : "";
        let raw = (named ? param.slice(eq + 1) : param).trim();
        if (!raw) continue;
        if (infobox) {
          if (!named || (shownParams && !shownParams.has(key))) continue;
          if (key === "bilde") continue;
          if (key === "posisjon" && parseCoordinates(raw)) continue;
          if (GAS_FIELDS.has(key)) raw = raw.replace(/^\s*(?:ja|nei|yes|no|x|-)\b[\s.,:;-]*/i, "");
        }
        const words = inline(raw, infobox ? `infobox:${key}` : `template:${lower}`);
        if (words.trim()) units.push({ kind: infobox ? `infobox:${key}` : `template:${lower}`, text: words });
      }
      return "";
    })
      .replaceAll(SHOWN, kind === "text" ? SHOWN : "")
      .replaceAll(WIDGET, kind === "text" ? WIDGET : "");

  /* Block-level tags lifted out first. */
  text = text.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, inner: string) => {
    units.push({ kind: "pre", text: decodeEntities(inner) });
    return `\n${SHOWN}\n`;
  });
  text = text.replace(/<math\b[^>]*>([\s\S]*?)<\/math>/gi, (_m, inner: string) => ` ${inner.replace(/[\\{}^_]/g, " ")} `);
  const gallery = (attrs: string, body: string) => {
    const caption = attrs.match(/caption\s*=\s*"([^"]*)"/i)?.[1];
    if (caption) units.push({ kind: "gallery caption", text: inline(caption, "gallery caption") });
    for (const line of body.split("\n")) {
      const [file, ...options] = splitTopLevel(line.trim(), "|");
      if (!file?.trim()) continue;
      const words: string[] = [];
      for (const option of options) {
        const trimmed = option.trim();
        if (/^alt\s*=/i.test(trimmed)) units.push({ kind: "alt", text: inline(trimmed.replace(/^alt\s*=\s*/i, ""), "alt"), file: file.replace(FILE_NS, "").trim() });
        else if (trimmed && !/^(?:link|lenke)\s*=/i.test(trimmed)) words.push(trimmed);
      }
      if (words.length) units.push({ kind: "gallery caption", text: inline(words.join(" "), "gallery caption"), file: file.replace(FILE_NS, "").trim() });
    }
    return `\n${SHOWN}\n`;
  };
  text = text.replace(/<gallery\b([^>]*)>([\s\S]*?)<\/gallery>/gi, (_m, attrs: string, body: string) => gallery(attrs, body));
  text = text.replace(/<gallery\b([^>]*)>((?:[ \t]*(?:\n[ \t]*(?:(?:file|fil|bilde|image):[^\n]*)?)*))/gi, (_m, attrs: string, body: string) => gallery(attrs, body));
  text = text.replace(/<googlemap\b[^>]*>([\s\S]*?)<\/googlemap>/gi, (_m, body: string) => {
    mapUnits(body.split("\n"));
    return `\n${WIDGET}\n`;
  });
  text = text.replace(/<display[ _]points\b[^>]*>([\s\S]*?)<\/display[ _]points>/gi, (_m, body: string) => {
    mapUnits(body.split(/[;\n]/));
    return `\n${WIDGET}\n`;
  });
  text = text.replace(WIDGETS, `\n${WIDGET}\n`).replace(/<(?:yr|moon|googlemap|dpl)\b[^>]*\/>/gi, `\n${WIDGET}\n`);
  text = text.replace(/<img\b[^>]*>/gi, "").replace(/<[\w-]+\.html?>/gi, "").replace(/<references\b[^>]*?(?:\/>|>[\s\S]*?<\/references>)/gi, "");
  // Footnotes and templates span lines; take them out before splitting into lines.
  text = text.replace(/<ref\b([^>]*?)(?:\/>|>([\s\S]*?)<\/ref>)/gi, (_m, _attrs, body: string | undefined) => {
    if (body?.trim()) units.push({ kind: "ref", text: inline(body, "ref") });
    return "";
  });
  text = templates(text, "text");
  text = text.replace(/<\/?(?:table|tr|td|th|tbody|thead|p|div|center|blockquote)\b[^>]*>/gi, "\n");

  /* Lines. */
  const lines = text.split("\n");
  type Heading = { unit: Unit; level: number };
  let open: Heading[] = [];
  const content = () => {
    for (const heading of open) heading.unit.empty = false;
    open = [];
  };
  const widget = () => {
    for (const heading of open) heading.unit.widget = true;
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) continue;
    if (line.startsWith("{|")) {
      let depth = 1;
      let last: Unit | null = null;
      while (index + 1 < lines.length && depth > 0) {
        index += 1;
        const row = lines[index].trim();
        if (row.startsWith("{|")) depth += 1;
        if (row.startsWith("|}")) {
          depth -= 1;
          continue;
        }
        if (row.startsWith("|-")) continue;
        const cells = row.startsWith("|+")
          ? [row.slice(2)]
          : row.startsWith("!")
            ? splitTopLevel(row.slice(1), "!!").flatMap((part) => splitTopLevel(part, "||"))
            : row.startsWith("|")
              ? splitTopLevel(row.slice(1), "||")
              : null;
        if (!cells) {
          if (last && row) last.text += ` ${inline(row, "table")}`;
          continue;
        }
        for (const cell of cells) {
          const parts = splitTopLevel(cell, "|");
          const body = parts.length > 1 && /=/.test(parts[0]) && !parts[0].includes("[[") ? parts.slice(1).join("|") : cell;
          last = { kind: "table", text: inline(body, "table") };
          units.push(last);
        }
      }
      content();
      continue;
    }
    const heading = line.match(/^(=+)\s*(.+?)\s*(=+)\s*$/);
    if (heading) {
      const level = Math.min(heading[1].length, heading[3].length);
      const unit: Unit = { kind: "heading", text: inline(heading[2], "heading"), empty: true };
      units.push(unit);
      open = [...open.filter((other) => other.level < level), { unit, level }];
      continue;
    }
    if (/^-{4,}$/.test(line)) continue;
    const words = inline(line.replace(/^[*#:;]+\s*/, ""), "text");
    if (words.includes(SHOWN)) content();
    if (words.includes(WIDGET)) widget();
    const plain = words.replaceAll(SHOWN, " ").replaceAll(WIDGET, " ").trim();
    if (plain) {
      units.push({ kind: "text", text: plain });
      content();
    }
  }
  // Units from inside templates and tags were added before the lines; a heading counts as empty only by its lines.
  return units.filter((unit) => unit.text.trim());
}

/* Readable text of a site page ----------------------------------------------------- */

function inlineWords(nodes: Inline[] | null | undefined): string {
  return (nodes ?? [])
    .map((node) => {
      if (node.t === "text" || node.t === "code") return node.v;
      if (node.t === "math") return ` ${node.tex.replace(/[\\{}^_]/g, " ")} `;
      if (node.t === "br") return " ";
      if (node.t === "ref") return " ";
      if (node.t === "link") {
        const shown = inlineWords(node.c);
        return node.kind === "external" && shown.trim() === displayUrl(node.href) ? " " : ` ${shown} `;
      }
      return inlineWords(node.c);
    })
    .join("");
}

function blockWords(block: Block, out: string[]) {
  switch (block.type) {
    case "heading":
      out.push(block.text);
      break;
    case "paragraph":
      out.push(inlineWords(block.content));
      break;
    case "list":
      for (const item of block.items) {
        out.push(inlineWords(item.content));
        for (const child of item.children) blockWords(child, out);
      }
      break;
    case "image":
      out.push(inlineWords(block.image.caption), block.image.alt ?? "");
      break;
    case "gallery":
      out.push(inlineWords(block.caption));
      for (const image of block.images) out.push(inlineWords(image.caption), image.alt ?? "");
      break;
    case "table":
      out.push(inlineWords(block.caption));
      for (const row of block.rows) for (const cell of row) out.push(inlineWords(cell.content));
      break;
    case "pre":
      out.push(block.text);
      break;
    case "references":
      for (const item of block.items) out.push(inlineWords(item));
      break;
    default:
      break;
  }
}

export function siteTexts(detail: EntryDetail): string[] {
  const out: string[] = [detail.title, inlineWords(detail.imageCaption), detail.image?.alt ?? "", inlineWords(detail.parking), inlineWords(detail.notes)];
  for (const block of detail.blocks) blockWords(block, out);
  for (const fact of detail.facts) out.push(inlineWords(fact.value));
  out.push(detail.level?.raw ?? "", detail.depth?.raw ?? "", detail.access?.raw ?? "", ...detail.life);
  if (detail.wreck) out.push(detail.wreck.vesselType ?? "", detail.wreck.sunk ?? "", detail.wreck.tonnage ?? "");
  if (detail.gas?.notes) out.push(detail.gas.notes);
  if (detail.contact) {
    const { phone, email, visitAddress, postAddress, orgNumber } = detail.contact;
    out.push(phone ?? "", email ?? "", visitAddress ?? "", postAddress ?? "", orgNumber ?? "");
  }
  for (const row of detail.openingHours) out.push(row.value);
  // The contact links, written out: an infobox's "www.klubb.no" is the link.
  return [...out.map((text) => text.replace(URL_RE, " ")), detail.contact?.website ?? "", detail.contact?.facebook ?? ""];
}

/**
 * What the page shows of it (--shown): as components/detail/entry-view.tsx
 * and article-view.tsx render it. Articles show no facts; a place shows a
 * raw level, depth or access value only when it could not be read, the GPS
 * text only beside a position, the picture's caption only with a picture,
 * the body without the picture shown at the top, and of the facts only those
 * its tables take.
 */
export function shownTexts(detail: EntryDetail): string[] {
  const out: string[] = [detail.title];
  const withCaption = (text: string[]) => out.push(...text);
  if (detail.image) withCaption([inlineWords(detail.imageCaption), detail.image.alt]);
  const heroSrc = detail.image && "src" in detail.image ? detail.image.src : undefined;
  const blocks =
    detail.kind === "article" || !heroSrc
      ? detail.blocks
      : detail.blocks.flatMap((block): Block[] => {
          if (block.type === "image") return block.image.src === heroSrc ? [] : [block];
          if (block.type === "gallery") return [{ ...block, images: block.images.filter((image) => image.src !== heroSrc) }];
          return [block];
        });
  for (const block of blocks) blockWords(block, out);
  if (detail.kind !== "article") {
    const isDive = detail.kind === "dive_site" || detail.kind === "wreck";
    out.push(inlineWords(detail.notes));
    if (isDive) {
      out.push(detail.level && detail.level.levels.length > 0 ? "" : (detail.level?.raw ?? ""));
      out.push(formatDepth(detail.depth) ?? detail.depth?.raw ?? "", depthNote(detail.depth) ?? "");
      out.push(formatAccess(detail.access) ?? detail.access?.raw ?? "", accessNote(detail.access) ?? "");
      out.push(inlineWords(detail.parking));
    } else {
      const gas = detail.gas;
      if (gas?.notes) out.push(gas.notes);
      for (const row of detail.openingHours) out.push(row.value);
    }
    if (detail.lat !== null && detail.lon !== null) out.push(inlineWords(detail.facts.find((fact) => fact.key === "gps")?.value));
    if (detail.contact) {
      const { phone, email, visitAddress, postAddress, orgNumber } = detail.contact;
      out.push(phone ?? "", email ?? "", visitAddress ?? "", postAddress ?? "", orgNumber ?? "");
    }
    const isWreck = detail.kind === "wreck";
    const tables = new Set<string>([...(isWreck ? [...VESSEL_FIELDS, ...LOSS_FIELDS] : []), ...DIVE_FIELDS.filter((key) => !SHOWN_ELSEWHERE.has(key) && key !== "dybde")]);
    for (const fact of detail.facts) {
      const shown = tables.has(fact.key) || (!HANDLED_FIELDS.has(fact.key) && !SHOWN_ELSEWHERE.has(fact.key) && fact.key !== "dybde");
      if (shown) out.push(inlineWords(fact.value));
    }
    out.push(...detail.life);
  }
  return [...out.map((text) => text.replace(URL_RE, " ")), detail.contact?.website ?? "", detail.contact?.facebook ?? ""];
}

/* Matching ------------------------------------------------------------------------- */

type Token = { word: string; shown: string };
const tokens = (text: string): Token[] =>
  [...text.normalize("NFC").matchAll(/[\p{L}\p{N}]+/gu)].map((match) => ({ word: match[0].toLocaleLowerCase("nb-NO"), shown: match[0] }));

export type Missing = { kind: string; text: string; unit: string; file?: string; empty?: boolean; widget?: boolean };
export type PageCoverage = { slug: string; words: number; kept: number; missing: Missing[] };

export function measure(slug: string, units: Unit[], site: string[]): PageCoverage {
  const siteWords = site.flatMap((text) => tokens(text).map((token) => token.word));
  const grams = new Set<string>();
  for (let n = 1; n <= 3; n += 1) for (let i = 0; i + n <= siteWords.length; i += 1) grams.add(siteWords.slice(i, i + n).join(" "));

  let words = 0;
  let kept = 0;
  const missing: Missing[] = [];
  for (const unit of units) {
    const list = tokens(unit.text);
    if (list.length === 0) continue;
    const found = new Array<boolean>(list.length).fill(false);
    if (list.length < 3) {
      if (grams.has(list.map((token) => token.word).join(" "))) found.fill(true);
    } else {
      for (let i = 0; i + 3 <= list.length; i += 1) {
        if (grams.has(`${list[i].word} ${list[i + 1].word} ${list[i + 2].word}`)) found.fill(true, i, i + 3);
      }
    }
    words += list.length;
    kept += found.filter(Boolean).length;
    let run: Token[] = [];
    const flush = () => {
      if (run.length > 0) missing.push({ kind: unit.kind, text: run.map((token) => token.shown).join(" "), unit: unit.text.replace(/\s+/g, " ").trim().slice(0, 300), file: unit.file, empty: unit.empty, widget: unit.widget });
      run = [];
    };
    list.forEach((token, i) => {
      if (found[i]) flush();
      else run.push(token);
    });
    flush();
  }
  return { slug, words, kept, missing };
}

/* Classes of what is missing ---------------------------------------------------------- */

/** Says who took a picture or film: "Foto: …", "Bilder af René B. Andersen", "Video av Niko Gerdau". */
const CREDIT = /\b(?:foto|fotograf\w*|copyright|tatt av)\b|©|\b(?:bilder?|bildene|video|film(?:et)?|filmet|fotografert)\s+(?:af|av|by|fra|tatt)\b/i;
const PLACEHOLDER =
  /^(?:(?:trenger|mangler|savner|ønsker|søker|legg til)\b[^.]{0,40}|kommer(?: snart)?|ukjent|ingen info(?:rmasjon)?(?: enda| ennå)?|ikke kjent|tbd|todo|n\/a|\?+|-+|…|\.\.\.)[.!]*$/i;

/** Classes that were never content: dropped on purpose by the converter. */
const NOT_CONTENT = new Set(["empty heading over a widget", "empty heading from the page skeleton", "placeholder text"]);

/** Empty headings the old page templates left on many pages ("Film", "Merknader"); filled in by the run. */
const skeleton = new Set<string>();

export function classify(item: Missing, missingFiles: Set<string>): string {
  const { kind, unit } = item;
  if (kind === "heading") {
    if (item.empty && item.widget) return "empty heading over a widget";
    if (item.empty) return CREDIT.test(unit) ? "empty heading: credit" : skeleton.has(unit.toLocaleLowerCase("nb-NO")) ? "empty heading from the page skeleton" : "empty heading";
    return CREDIT.test(unit) ? "heading text replaced by a section title: credit" : "heading text replaced by a section title";
  }
  if ((kind === "caption" || kind === "gallery caption" || kind === "alt") && item.file && missingFiles.has(mediaKey(item.file)))
    return "caption of a picture the archive lacks";
  if (kind === "caption" || kind === "gallery caption") return "caption";
  if (kind === "alt") return "alt text";
  if (kind.startsWith("infobox:")) return `infobox value (${kind.slice(8)})`;
  if (kind.startsWith("template:")) return `template (${kind.slice(9)})`;
  if (kind === "text" && PLACEHOLDER.test(unit.trim())) return "placeholder text";
  return kind;
}

/* Run ------------------------------------------------------------------------------------ */

if (import.meta.main) {
  const args = process.argv.slice(2);
  const shown = args.includes("--shown");
  const db = new Database(DB_PATH, { readonly: true });
  const rows = db.query("select id, title, slug, raw_text as raw from pages where namespace = 0").all() as Array<{ id: number; title: string; slug: string; raw: string }>;
  const sources = new Map<string, { title: string; raw: string }>();
  const bySlug = new Map(rows.map((row) => [row.slug, row]));
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const row of rows) sources.set(row.slug, { title: row.title, raw: row.raw });
  if (fs.existsSync(REVISIONS)) {
    const newest = new Map<number, { revid: number; timestamp: string; title: string; text: string }>();
    for (const line of fs.readFileSync(REVISIONS, "utf8").split("\n")) {
      if (!line) continue;
      const revision = JSON.parse(line) as { revid: number; pageid: number; ns: number; title: string; timestamp: string; text: string | null };
      if (revision.ns !== 0 || revision.text === null) continue;
      const current = newest.get(revision.pageid);
      if (!current || revision.timestamp > current.timestamp || (revision.timestamp === current.timestamp && revision.revid > current.revid))
        newest.set(revision.pageid, { revid: revision.revid, timestamp: revision.timestamp, title: revision.title, text: revision.text });
    }
    for (const [pageid, revision] of newest) {
      const row = byId.get(pageid);
      const slug = row && row.title === revision.title ? row.slug : slugifyTitle(revision.title);
      sources.set(slug, { title: revision.title, raw: revision.text });
    }
  }
  const missingFiles = new Set<string>();
  const mediaNames = new Set((db.query("select filename_norm as norm from media_files where path like 'images/%'").all() as Array<{ norm: string }>).map((row) => row.norm));
  // What each infobox template showed: the parameters its own wikitext uses.
  const infoboxParams: InfoboxParams = new Map();
  for (const row of db.query("select title, raw_text as raw from pages where namespace = 10 and lower(title) like 'mal:info%'").all() as Array<{ title: string; raw: string }>) {
    const name = row.title.replace(/^mal:/i, "").toLowerCase().replace(/[_\s]+/g, " ");
    infoboxParams.set(name, new Set([...row.raw.matchAll(/\{\{\{([^|}]+)/g)].map((match) => match[1].trim().toLowerCase())));
  }
  db.close();

  const docs = JSON.parse(fs.readFileSync(DOCS_PATH, "utf8")) as Record<string, { updatedAt: string | null; doc: PageDoc }>;
  const results: Array<PageCoverage & { share: number }> = [];
  for (const [slug, record] of Object.entries(docs)) {
    const source = sources.get(slug) ?? sources.get(bySlug.get(slug)?.slug ?? "");
    if (!source) {
      console.warn(`No old text for ${slug}`);
      continue;
    }
    const units = readableUnits(source.raw, source.title, infoboxParams);
    for (const unit of units) {
      if (unit.file) {
        const key = mediaKey(unit.file);
        if (!mediaNames.has(key)) missingFiles.add(key);
      }
    }
    const detail = buildFromDoc(slug, record.doc, record.updatedAt).detail;
    const result = measure(slug, units, shown ? shownTexts(detail) : siteTexts(detail));
    results.push({ ...result, share: result.words ? result.kept / result.words : 1 });
  }
  results.sort((a, b) => a.share - b.share);
  const emptyHeadings = new Map<string, Set<string>>();
  for (const result of results)
    for (const item of result.missing)
      if (item.kind === "heading" && item.empty) emptyHeadings.set(item.unit.toLocaleLowerCase("nb-NO"), (emptyHeadings.get(item.unit.toLocaleLowerCase("nb-NO")) ?? new Set()).add(result.slug));
  for (const [text, pages] of emptyHeadings) if (pages.size >= 5) skeleton.add(text);

  const pct = (share: number) => `${(share * 100).toFixed(1)} %`;
  const page = args.includes("--page") ? args[args.indexOf("--page") + 1] : null;
  if (page) {
    const result = results.find((candidate) => candidate.slug === page);
    if (!result) throw new Error(`No page ${page}`);
    console.log(`${page}: ${result.kept}/${result.words} words kept (${pct(result.share)})`);
    for (const item of result.missing) console.log(`- [${classify(item, missingFiles)}] «${item.text}»${item.text !== item.unit ? `  in «${item.unit}»` : ""}`);
    process.exit(0);
  }

  const total = results.reduce((sum, result) => sum + result.words, 0);
  const kept = results.reduce((sum, result) => sum + result.kept, 0);
  const under = (limit: number) => results.filter((result) => result.share < limit).length;
  console.log(`${shown ? "Shown on the page" : "Held in the document"}: ${results.length} pages, ${kept}/${total} words kept (${pct(kept / total)}). Under 90 %: ${under(0.9)} pages; under 70 %: ${under(0.7)}.`);
  // The same without what was never content: headings over a widget or left empty by a page skeleton, and placeholders.
  const notContent = (item: Missing) => NOT_CONTENT.has(classify(item, missingFiles));
  const contentShare = results.map((result) => {
    const ignored = result.missing.filter(notContent).reduce((sum, item) => sum + tokens(item.text).length, 0);
    const words = result.words - ignored;
    return { slug: result.slug, words, share: words ? result.kept / words : 1 };
  });
  const contentTotal = contentShare.reduce((sum, result) => sum + result.words, 0);
  const contentUnder = (limit: number) => contentShare.filter((result) => result.share < limit).length;
  console.log(`Content only (${[...NOT_CONTENT].join(", ")} left out): ${kept}/${contentTotal} words kept (${pct(kept / contentTotal)}). Under 90 %: ${contentUnder(0.9)} pages; under 70 %: ${contentUnder(0.7)}.`);

  const classes = new Map<string, { words: number; fragments: number; pages: Set<string>; examples: string[] }>();
  for (const result of results) {
    for (const item of result.missing) {
      const name = classify(item, missingFiles);
      const entry = classes.get(name) ?? { words: 0, fragments: 0, pages: new Set<string>(), examples: [] };
      entry.words += tokens(item.text).length;
      entry.fragments += 1;
      entry.pages.add(result.slug);
      if (entry.examples.length < 3) entry.examples.push(`${result.slug}: «${item.text.slice(0, 80)}»`);
      classes.set(name, entry);
    }
  }
  console.log("\nMissing, by class (words, fragments, pages; examples):");
  for (const [name, entry] of [...classes].sort((a, b) => b[1].words - a[1].words)) {
    console.log(`- ${name}: ${entry.words} words, ${entry.fragments} fragments, ${entry.pages.size} pages; ${entry.examples.join("; ")}`);
  }

  const listed = args.includes("--all") ? results : results.filter((result) => result.share < 0.9);
  console.log(`\n${args.includes("--all") ? "Every page" : "Pages under 90 %"}:`);
  for (const result of listed) console.log(`${pct(result.share).padStart(8)}  ${String(result.words - result.kept).padStart(5)} missing  ${result.slug}`);

  const json = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;
  if (json) {
    const out = results.map((result) => ({ slug: result.slug, words: result.words, kept: result.kept, missing: result.missing.map((item) => ({ ...item, class: classify(item, missingFiles) })) }));
    fs.writeFileSync(json, `${JSON.stringify(out, null, 1)}\n`);
  }
}
