import { MARK, cleanTitle, inlineText, parseInline, type InlineContext } from "./inline";
import { mathInline } from "./math";
import { decodeEntities, findClosing, replaceTemplates, slugifyHeading, splitTopLevel } from "./scan";
import type { Block, ImageRef, Inline, ListBlock, ParseOptions, ParsedDocument, TableCell } from "./types";

/** Block-level placeholder: `\u0002KIND:index\u0002` on its own line. */
const BLOCK = "\u0002";

const CATEGORY_LINK = /\[\[\s*(?:Kategori|Category)\s*:([^\]|]+)(?:\|[^\]]*)?\]\]/gi;
const FILE_PREFIX = /^\s*(?:fil|file|bilde|image)\s*:/i;
const MAGIC_WORDS = /__(NOTOC|TOC|FORCETOC|NOEDITSECTION|NEWSECTIONLINK|NOGALLERY|HIDDENCAT|INDEX|NOINDEX|STATICREDIRECT|DISAMBIG)__/g;

/**
 * Text a contributor left as a reminder rather than content ("Trenger info").
 * A section containing only such text is removed.
 */
const PLACEHOLDER =
  /^(?:(?:trenger|mangler|savner|ønsker|søker|legg til)\b[^.]{0,40}|kommer(?: snart)?|ukjent|ingen info(?:rmasjon)?(?: enda| ennå)?|ikke kjent|tbd|todo|n\/a|\?+|-+|…|\.\.\.)[.!]*$/i;

type Extracted = {
  galleries: Array<{ attrs: string; body: string }>;
  pre: string[];
  sketchfab: string[];
  youtube: string[];
  vimeo: string[];
  refs: string[];
  maps: MapPoint[][];
};

/** A marker on one of the old wiki's maps: where it was and what it said. */
type MapPoint = { lat: string; lon: string; icon: string; label: string; text: string };

export function parseWikiText(source: string, options: ParseOptions = {}): ParsedDocument {
  const categories = extractCategories(source);
  const ctx: InlineContext = { ...options, nowiki: [], math: [] };
  const extracted: Extracted = { galleries: [], pre: [], sketchfab: [], youtube: [], vimeo: [], refs: [], maps: [] };
  const text = preprocess(source, ctx, extracted, options.title ?? "");

  const footnotes = extracted.refs.map((ref) => parseInline(ref, ctx));
  let referencesPlaced = false;
  const blocks = parseBlocks(text, ctx, extracted, footnotes, () => {
    referencesPlaced = true;
  });
  if (!referencesPlaced && footnotes.length > 0) blocks.push({ type: "references", items: footnotes });

  const finished = mergeImageRuns(pruneEmptySections(blocks));
  assignHeadingIds(finished);

  return { blocks: finished, categories, imageFiles: collectImageFiles(finished) };
}

export function extractCategories(source: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const match of source.matchAll(CATEGORY_LINK)) {
    const name = cleanTitle(match[1]);
    const key = name.toLocaleLowerCase("nb-NO");
    if (name && !seen.has(key)) {
      seen.add(key);
      result.push(name);
    }
  }
  return result;
}

/* ------------------------------------------------------------------------ */
/* Preprocessing: strip comments, protect nowiki, lift block-level tags.     */
/* ------------------------------------------------------------------------ */

function preprocess(source: string, ctx: InlineContext, extracted: Extracted, title: string): string {
  let text = source.replace(/\r\n?/g, "\n");
  text = text.replace(/<!--[\s\S]*?(?:-->|$)/g, "");
  // A picture link whose `]]` slipped onto the next line (Ramtonveggen) is still one picture.
  text = text.replace(/(\[\[\s*(?:fil|file|bilde|image)\s*:[^[\]\n]*)\n[ \t]*\]\]/gi, "$1]]");
  text = text.replace(/<nowiki\s*\/>/gi, "");
  text = text.replace(/<nowiki>([\s\S]*?)<\/nowiki>/gi, (_m, inner: string) => {
    ctx.nowiki.push(decodeEntities(inner));
    return `${MARK.nowiki}N${ctx.nowiki.length - 1}${MARK.nowiki}`;
  });
  text = text.replace(/<math\b[^>]*>([\s\S]*?)<\/math>/gi, (_m, inner: string) => {
    ctx.math!.push(mathInline(decodeEntities(inner)));
    return `${MARK.math}M${ctx.math!.length - 1}${MARK.math}`;
  });
  text = text.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, inner: string) => {
    extracted.pre.push(decodeEntities(inner.replace(/^\n+|\n+$/g, "")));
    return blockMark("PRE", extracted.pre.length - 1);
  });
  text = text.replace(/<gallery\b([^>]*)>([\s\S]*?)<\/gallery>/gi, (_m, attrs: string, body: string) => {
    extracted.galleries.push({ attrs, body });
    return blockMark("GALLERY", extracted.galleries.length - 1);
  });
  // An unclosed <gallery> runs over the file lines that follow it.
  text = text.replace(/<gallery\b([^>]*)>((?:[ \t]*(?:\n[ \t]*(?:(?:file|fil|bilde|image):[^\n]*)?)*))/gi, (_m, attrs: string, body: string) => {
    extracted.galleries.push({ attrs, body });
    return `${blockMark("GALLERY", extracted.galleries.length - 1)}\n`;
  });
  // Maps with markers of their own (entry points, parking, other sites) keep
  // them as a list; a map of only the page's own position is left to the site's map.
  const map = (points: MapPoint[]) => {
    extracted.maps.push(points);
    return blockMark("MAP", extracted.maps.length - 1);
  };
  text = text.replace(/<googlemap\b[^>]*>([\s\S]*?)<\/googlemap\s*>/gi, (_m, body: string) => map(googlemapPoints(body)));
  text = text.replace(/<display[ _]points\b[^>]*>([\s\S]*?)<\/display[ _]points\s*>/gi, (_m, body: string) => map(displayPoints(body)));
  text = text.replace(/\{\{\s*#display_points\s*:([^{}]*)\}\}/gi, (_m, body: string) => map(displayPoints(body)));
  // Extension tags whose output was a widget (yr.no weather, moon phase, page
  // lists). The site shows its own map and conditions.
  text = text.replace(/<(yr|moon|dpl|dynamicpagelist|googlemap|display points|inputbox|categorytree|rss|imagemap|timeline)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  text = text.replace(/<(?:yr|moon|googlemap|dpl)\b[^>]*\/>/gi, "");
  // Stray HTML from copied web pages: <img …> and link stubs like <peugen.html>.
  text = text.replace(/<img\b[^>]*>/gi, "").replace(/<[\w-]+\.html?>/gi, "");
  text = text.replace(/<sketchfab\b[^>]*>\s*([0-9a-f]{32})\s*<\/sketchfab>/gi, (_m, id: string) => {
    extracted.sketchfab.push(id);
    return blockMark("SKETCHFAB", extracted.sketchfab.length - 1);
  });
  text = text.replace(/<sketchfab\b[^>]*>[\s\S]*?<\/sketchfab>/gi, "");

  // Footnotes. Named refs reuse the number of their first definition.
  const named = new Map<string, number>();
  text = text.replace(/<ref\b([^>]*?)(?:\/>|>([\s\S]*?)<\/ref>)/gi, (_m, attrs: string, body: string | undefined) => {
    const name = attrs.match(/name\s*=\s*"?([^"/>]+?)"?\s*$/i)?.[1]?.trim();
    if (name && named.has(name)) return `${MARK.ref}R${named.get(name)}${MARK.ref}`;
    if (body === undefined || !body.trim()) return "";
    extracted.refs.push(body.trim());
    const n = extracted.refs.length;
    if (name) named.set(name, n);
    return `${MARK.ref}R${n}${MARK.ref}`;
  });
  text = text.replace(/<references\b[^>]*?(?:\/>|>[\s\S]*?<\/references>)/gi, blockMark("REFERENCES", 0));

  text = text.replace(CATEGORY_LINK, "");
  text = text.replace(MAGIC_WORDS, "");

  text = replaceTemplates(text, (inner) => handleTemplate(inner, extracted, title));

  // Inline HTML. Formatting tags map to wikitext quotes; wrappers are dropped.
  text = text
    .replace(/<br\s*[\\/]?\s*>/gi, MARK.br)
    .replace(/<\/?(?:b|strong)\s*>/gi, "'''")
    .replace(/<\/?(?:i|em)\s*>/gi, "''")
    .replace(/<\/?p\b[^>]*>/gi, "\n\n")
    .replace(/<\/?(?:center|div|span|font|big|small|u|s|strike|del|ins|tt|code|blockquote|section|abbr|cite|onlyinclude|includeonly|noinclude|poem|mark)\b[^>]*>/gi, "")
    .replace(/<\/?(?:sup|sub)\b[^>]*>/gi, "")
    .replace(/<\/?(?:table|tr|td|th|tbody|thead)\b[^>]*>/gi, "\n")
    .replace(/<(?:hr)\s*\/?>/gi, "\n----\n");

  return text;
}

function blockMark(kind: string, index: number) {
  return `\n${BLOCK}${kind}:${index}${BLOCK}\n`;
}

function handleTemplate(inner: string, extracted: Extracted, title: string): string {
  const parts = splitTopLevel(inner, "|");
  const name = (parts[0] ?? "").trim();
  const lower = name.toLowerCase();

  if (lower === "#ev:youtube" || lower === "#ev:youtubehd" || lower === "#evp:youtube" || lower === "youtube") {
    const id = extractYoutubeId(parts.slice(1).join("|"));
    if (!id) return "";
    extracted.youtube.push(id);
    return blockMark("YOUTUBE", extracted.youtube.length - 1);
  }
  if (lower === "#ev:vimeo" || lower === "vimeo") {
    const id = parts[1]?.match(/(\d{6,})/)?.[1];
    if (!id) return "";
    extracted.vimeo.push(id);
    return blockMark("VIMEO", extracted.vimeo.length - 1);
  }
  if (lower === "!") return "|";
  if (lower === "pagename" || lower === "fullpagename") return title;
  return "";
}

function extractYoutubeId(value: string): string | null {
  const trimmed = value.trim();
  const fromUrl = trimmed.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  if (fromUrl) return fromUrl[1];
  const bare = trimmed.split("|")[0]?.trim();
  return bare && /^[A-Za-z0-9_-]{11}$/.test(bare) ? bare : null;
}

/* ------------------------------------------------------------------------ */
/* Block parsing.                                                            */
/* ------------------------------------------------------------------------ */

function parseBlocks(
  text: string,
  ctx: InlineContext,
  extracted: Extracted,
  footnotes: Inline[][],
  onReferences: () => void
): Block[] {
  const blocks: Block[] = [];
  const lines = text.split("\n");
  let paragraph: string[] = [];
  let listStack: ListBlock[] = [];
  /** Standalone <br> lines buffered after prose: emitted inline when text resumes, discarded at a block edge. */
  let pendingBreaks = 0;
  /** Thumbnails trailing a line of prose, queued to follow the paragraph they stood on. */
  let pendingImages: ImageBlock[] = [];

  const flushParagraph = () => {
    pendingBreaks = 0;
    if (paragraph.length === 0) {
      if (pendingImages.length > 0) {
        blocks.push(...pendingImages);
        pendingImages = [];
      }
      return;
    }
    const content = parseInline(paragraph.join("\n"), ctx);
    paragraph = [];
    if (content.length > 0) blocks.push({ type: "paragraph", content });
    if (pendingImages.length > 0) {
      blocks.push(...pendingImages);
      pendingImages = [];
    }
  };

  /** Push a line of prose, emitting any buffered <br> lines inline before it. */
  const pushLine = (text: string) => {
    if (pendingBreaks > 0 && paragraph.length > 0) {
      paragraph.push(MARK.br.repeat(pendingBreaks) + text);
      pendingBreaks = 0;
    } else {
      paragraph.push(text);
    }
  };
  const endList = () => {
    listStack = [];
  };
  const flushAll = () => {
    flushParagraph();
    endList();
  };

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const line = rawLine.trim();

    if (!line) {
      flushAll();
      continue;
    }
    if (line === MARK.br) {
      // A <br> alone on a line stays with the prose above when text resumes,
      // instead of splitting the paragraph open.
      if (paragraph.length > 0) {
        pendingBreaks += 1;
        continue;
      }
      flushAll();
      continue;
    }

    const placeholder = line.match(new RegExp(`^${BLOCK}([A-Z]+):(\\d+)${BLOCK}$`));
    if (placeholder) {
      flushAll();
      const block = placeholderBlock(placeholder[1], Number(placeholder[2]), ctx, extracted, footnotes);
      if (placeholder[1] === "REFERENCES") onReferences();
      if (block) blocks.push(block);
      continue;
    }

    if (line.startsWith("{|")) {
      flushAll();
      const tableLines = [line];
      let depth = 1;
      while (index + 1 < lines.length && depth > 0) {
        index += 1;
        const next = lines[index].trim();
        if (next.startsWith("{|")) depth += 1;
        if (next.startsWith("|}")) depth -= 1;
        tableLines.push(next);
      }
      const table = parseTable(tableLines, ctx);
      if (table) blocks.push(table);
      continue;
    }

    const heading = matchHeading(line);
    if (heading) {
      flushAll();
      const content = parseInline(heading.text, ctx);
      const textValue = inlineText(content);
      if (textValue) {
        const block: Block = { type: "heading", level: heading.level, text: textValue, id: "" };
        // MediaWiki includes numbered footnote markers in fragment identifiers.
        if (heading.text.includes(MARK.ref)) {
          block.originalAnchor = inlineText(parseInline(heading.text.replace(/\u0001R(\d+)\u0001/g, "[$1]"), ctx)).replace(/\s+/g, "_");
        }
        headingDepth.set(block, heading.depth);
        blocks.push(block);
      }
      continue;
    }

    if (/^-{4,}$/.test(line)) {
      flushAll();
      blocks.push({ type: "hr" });
      continue;
    }

    const listMatch = line.match(/^([*#]+[*#:]*)\s*(.*)$/);
    if (listMatch && !line.startsWith("#REDIRECT")) {
      flushParagraph();
      listStack = appendListItem(blocks, listStack, listMatch[1], listMatch[2], ctx);
      continue;
    }

    const definition = line.match(/^([;:]+)\s*(.*)$/);
    if (definition) {
      flushAll();
      const marker = definition[1];
      if (marker.startsWith(";")) {
        const [term, ...rest] = splitTopLevel(definition[2], ":");
        const termNodes = parseInline(term, ctx);
        const desc = rest.join(":").trim();
        const content: Inline[] = termNodes.length > 0 ? [{ t: "strong", c: termNodes }] : [];
        if (desc) content.push({ t: "text", v: " " }, ...parseInline(desc, ctx));
        if (content.length > 0) blocks.push({ type: "paragraph", content });
      } else {
        const content = parseInline(definition[2], ctx);
        if (content.length > 0) blocks.push({ type: "paragraph", content, indent: Math.min(marker.length, 3) });
      }
      continue;
    }

    // Lift embedded images out of the running text. Thumbnails trailing a line
    // of prose stay with that paragraph: the prose keeps its place and the
    // pictures follow when the paragraph flushes, instead of splitting it open.
    const { images, rest, trailing } = liftImages(line, ctx);
    if (images.length > 0) {
      if (trailing && rest.trim() && paragraph.length > 0) {
        pushLine(rest.trim());
        pendingImages.push(...images);
        continue;
      }
      flushAll();
      blocks.push(...images);
      if (rest.trim()) pushLine(rest.trim());
      continue;
    }

    endList();
    pushLine(line);
  }

  flushAll();
  return blocks;
}

/**
 * How many "=" a heading had. "=Bruk=" and "==Fordeler==" both become level
 * 2, but the second is a section of the first, so the first is not empty.
 */
const headingDepth = new WeakMap<Block, number>();

function matchHeading(line: string): { level: 2 | 3 | 4; depth: number; text: string } | null {
  const match = line.match(/^(=+)\s*(.+?)\s*(=+)\s*$/);
  if (!match) return null;
  const depth = Math.min(match[1].length, match[3].length);
  if (depth < 1 || depth > 6) return null;
  const extraLeft = match[1].length - depth;
  const extraRight = match[3].length - depth;
  const text = `${"=".repeat(extraLeft)}${match[2]}${"=".repeat(extraRight)}`.trim();
  const level = depth <= 2 ? 2 : depth === 3 ? 3 : 4;
  return text ? { level, depth, text } : null;
}

function placeholderBlock(kind: string, index: number, ctx: InlineContext, extracted: Extracted, footnotes: Inline[][]): Block | null {
  if (kind === "YOUTUBE") return { type: "youtube", id: extracted.youtube[index] };
  if (kind === "VIMEO") return { type: "vimeo", id: extracted.vimeo[index] };
  if (kind === "SKETCHFAB") return { type: "sketchfab", id: extracted.sketchfab[index] };
  if (kind === "PRE") return extracted.pre[index]?.trim() ? { type: "pre", text: extracted.pre[index] } : null;
  if (kind === "MAP") return mapList(extracted.maps[index], ctx);
  if (kind === "REFERENCES") return footnotes.length > 0 ? { type: "references", items: footnotes } : null;
  if (kind === "GALLERY") {
    const gallery = extracted.galleries[index];
    const images = gallery.body
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [file, ...captionParts] = splitTopLevel(line, "|");
        const caption = captionParts
          .filter((part) => !/^\s*(?:alt|link|lenke)\s*=/i.test(part))
          .join("|")
          .trim();
        const ref: ImageRef = { file: cleanTitle(file.replace(FILE_PREFIX, "")) };
        if (caption) {
          ref.caption = parseInline(caption, ctx);
          ref.alt = inlineText(ref.caption);
        }
        return ref;
      })
      // A gallery can contain a video. Keep the caption even if the
      // archive only contains photographs.
      .filter((ref) => /\.(jpe?g|png|gif|webp|mp4|webm|ogv|mov)$/i.test(ref.file));
    if (images.length === 0) return null;
    const caption = gallery.attrs.match(/caption\s*=\s*"([^"]*)"/i)?.[1]?.trim();
    return { type: "gallery", images, ...(caption ? { caption: parseInline(decodeEntities(caption), ctx) } : {}) };
  }
  return null;
}

/* Maps -------------------------------------------------------------------- */

/** Marker text is wikitext with the odd line break or picture of a shop front in it. */
const markerText = (value: string) => value.replace(/<br\s*[\\/]?\s*>/gi, " ").replace(/<\/?[a-z][^>]*>/gi, "").replace(/\s+/g, " ").trim();

const POINT = /^\s*(?:\(([^)]*)\)\s*)?(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*(?:[,|~-]\s*(.*))?$/;

/** Extension:Google Maps 0.9: "lat, lon, Title" (an icon letter "(P)" may lead), then lines of description. */
function googlemapPoints(body: string): MapPoint[] {
  const points: MapPoint[] = [];
  for (const line of body.split("\n")) {
    const trimmed = markerText(line);
    if (!trimmed || trimmed.startsWith("|") || !/[\p{L}\p{N}]/u.test(trimmed)) continue;
    const match = trimmed.match(POINT);
    if (match) points.push({ icon: match[1]?.trim() ?? "", lat: match[2], lon: match[3], label: match[4]?.trim() ?? "", text: "" });
    else if (points.length > 0) {
      const point = points[points.length - 1];
      if (!point.label) point.label = trimmed;
      else point.text = point.text ? `${point.text} ${trimmed}` : trimmed;
    }
  }
  return points;
}

/** Semantic Maps: "lat, lon~Title~Description" or "lat, lon|Title", one per line or separated by ";". */
function displayPoints(body: string): MapPoint[] {
  const points: MapPoint[] = [];
  for (const part of body.split(/[;\n]/)) {
    const trimmed = markerText(part);
    if (!trimmed || trimmed.startsWith("|")) continue;
    const match = trimmed.match(POINT);
    if (!match) continue;
    const [label = "", ...text] = (match[4] ?? "").split("~");
    points.push({ icon: match[1]?.trim() ?? "", lat: match[2], lon: match[3], label: label.trim(), text: text.join(" ").trim() });
  }
  return points;
}

function mapList(points: MapPoint[], ctx: InlineContext): Block | null {
  const key = (value: string) => cleanTitle(value).toLocaleLowerCase("nb-NO");
  const own = (point: MapPoint) => !point.text && (!point.label || key(point.label) === key(ctx.title ?? ""));
  if (points.length === 0 || (points.length === 1 && own(points[0]))) return null;
  const items = points.map((point) => {
    const text = point.text && key(point.text) !== key(point.label) ? `– ${point.text}` : "";
    const label = [point.icon && !point.label ? point.icon : "", point.label, text].filter(Boolean).join(" ");
    const content = parseInline(`${label}${label ? " " : ""}(${point.lat}, ${point.lon})`, ctx);
    return { content, children: [] };
  });
  return { type: "list", ordered: false, items };
}

/* Lists ------------------------------------------------------------------ */

function appendListItem(blocks: Block[], stack: ListBlock[], marker: string, body: string, ctx: InlineContext): ListBlock[] {
  const content = parseInline(body, ctx);
  const continuation = marker.endsWith(":");
  const levels = marker.replace(/:+$/, "");

  if (continuation && stack.length > 0) {
    const list = stack[Math.min(levels.length, stack.length) - 1];
    const item = list.items[list.items.length - 1];
    if (item && content.length > 0) item.content.push({ t: "br" }, ...content);
    return stack;
  }

  const next = stack.slice(0, levels.length);
  for (let depth = 0; depth < levels.length; depth += 1) {
    const ordered = levels[depth] === "#";
    if (next[depth] && next[depth].ordered === ordered && (depth === levels.length - 1 || next[depth].items.length > 0)) continue;
    const list: ListBlock = { type: "list", ordered, items: [] };
    if (depth === 0) {
      blocks.push(list);
    } else {
      const parent = next[depth - 1];
      if (parent.items.length === 0) parent.items.push({ content: [], children: [] });
      parent.items[parent.items.length - 1].children.push(list);
    }
    next[depth] = list;
    next.length = depth + 1;
  }
  const list = next[levels.length - 1];
  if (content.length > 0) list.items.push({ content, children: [] });
  return next;
}

/* Images ----------------------------------------------------------------- */

type ImageBlock = Extract<Block, { type: "image" }>;

function liftImages(line: string, ctx: InlineContext): { images: ImageBlock[]; rest: string; trailing: boolean } {
  if (!/\[\[\s*(?:fil|file|bilde|image)\s*:/i.test(line)) return { images: [], rest: line, trailing: false };
  const images: ImageBlock[] = [];
  let rest = "";
  let i = 0;
  let seenImage = false;
  let textAfterImage = false;
  while (i < line.length) {
    const start = line.indexOf("[[", i);
    if (start < 0) {
      const tail = line.slice(i);
      rest += tail;
      if (seenImage && tail.trim()) textAfterImage = true;
      break;
    }
    const end = findClosing(line, start, "[[", "]]");
    if (end < 0) {
      const tail = line.slice(i);
      rest += tail;
      if (seenImage && tail.trim()) textAfterImage = true;
      break;
    }
    const inner = line.slice(start + 2, end);
    if (FILE_PREFIX.test(inner)) {
      const before = line.slice(i, start);
      rest += before;
      if (seenImage && before.trim()) textAfterImage = true;
      seenImage = true;
      const image = parseImageLink(inner, ctx);
      if (image) images.push(image);
    } else {
      const segment = line.slice(i, end + 2);
      rest += segment;
      if (seenImage && segment.trim()) textAfterImage = true;
    }
    i = end + 2;
  }
  return { images, rest: rest.replace(new RegExp(MARK.br, "g"), " "), trailing: images.length > 0 && !textAfterImage };
}

function parseImageLink(inner: string, ctx: InlineContext): ImageBlock | null {
  const [fileRaw, ...options] = splitTopLevel(inner, "|");
  const file = cleanTitle(fileRaw.replace(FILE_PREFIX, ""));
  if (!/\.(jpe?g|png|gif|webp)$/i.test(file)) return null;
  let framed = false;
  let float: ImageBlock["float"] = "none";
  let explicitFloat = false;
  let caption = "";
  let alt: string | undefined;

  for (const option of options) {
    const value = option.trim();
    const lower = value.toLowerCase();
    if (/^(thumb|thumbnail|miniatyr|mini|frame|framed|ramme|innrammet)$/.test(lower)) framed = true;
    else if (/^(left|venstre)$/.test(lower)) {
      float = "left";
      explicitFloat = true;
    } else if (/^(right|høyre)$/.test(lower)) {
      float = "right";
      explicitFloat = true;
    } else if (/^(center|centre|sentrert|senter|midtstilt|none|ingen)$/.test(lower)) {
      float = "none";
      explicitFloat = true;
    } else if (/^\d*\s*x?\s*\d+\s*px$/.test(lower)) continue;
    else if (/^(frameless|rammeløs|border|kantlinje|upright.*|baseline|middle|sub|super|top|text-top|bottom|text-bottom)$/.test(lower)) continue;
    else if (/^alt\s*=/.test(lower)) alt = value.replace(/^alt\s*=\s*/i, "");
    else if (/^(link|lenke|page|side|class|lang)\s*=/.test(lower)) continue;
    else if (value) caption = value;
  }

  if (framed && !explicitFloat) float = "right";
  const image: ImageRef = { file };
  if (caption) {
    image.caption = parseInline(caption, ctx);
    if (image.caption.length === 0) delete image.caption;
  }
  const altText = alt ?? (image.caption ? inlineText(image.caption) : undefined);
  if (altText) image.alt = altText;
  return { type: "image", image, float, framed };
}

/* Tables ----------------------------------------------------------------- */

function parseTable(lines: string[], ctx: InlineContext): Block | null {
  const rows: TableCell[][] = [];
  let row: TableCell[] = [];
  let caption: Inline[] | undefined;
  let lastCell: { cell: TableCell; source: string } | null = null;

  const pushRow = () => {
    if (row.length > 0) rows.push(row);
    row = [];
    lastCell = null;
  };

  for (const line of lines.slice(1)) {
    if (line.startsWith("|}")) break;
    if (line.startsWith("{|")) continue;
    if (line.startsWith("|+")) {
      caption = parseInline(stripCellAttributes(line.slice(2)), ctx);
      continue;
    }
    if (line.startsWith("|-")) {
      pushRow();
      continue;
    }
    if (line.startsWith("!") || line.startsWith("|")) {
      const header = line.startsWith("!");
      const cellsSource = splitTopLevel(line.slice(1), header ? "!!" : "||").flatMap((part) =>
        header ? splitTopLevel(part, "||") : [part]
      );
      for (const source of cellsSource) {
        const { attrs, body } = splitCellAttributes(source);
        const cell: TableCell = { header, content: parseInline(body, ctx) };
        const colspan = Number(attrs.match(/colspan\s*=\s*"?(\d+)/i)?.[1]);
        const rowspan = Number(attrs.match(/rowspan\s*=\s*"?(\d+)/i)?.[1]);
        if (colspan > 1) cell.colspan = colspan;
        if (rowspan > 1) cell.rowspan = rowspan;
        row.push(cell);
        lastCell = { cell, source: body };
      }
      continue;
    }
    if (lastCell && line) {
      const current: { cell: TableCell; source: string } = lastCell;
      current.source = `${current.source}${MARK.br}${line}`;
      current.cell.content = parseInline(current.source, ctx);
    }
  }
  pushRow();

  // Rows of empty cells (often a blank header row) only draw an empty band.
  const filled = rows.filter((cells) => cells.some((cell) => inlineText(cell.content) !== ""));
  if (filled.length === 0) return null;
  return { type: "table", rows: filled, ...(caption && caption.length > 0 ? { caption } : {}) };
}

function splitCellAttributes(source: string): { attrs: string; body: string } {
  const parts = splitTopLevel(source, "|");
  if (parts.length > 1 && /^\s*[a-z-]+\s*=/i.test(parts[0]) && !parts[0].includes("[[")) {
    return { attrs: parts[0], body: parts.slice(1).join("|") };
  }
  return { attrs: "", body: source };
}

function stripCellAttributes(source: string) {
  return splitCellAttributes(source).body;
}

/* Post-processing --------------------------------------------------------- */

function isPlaceholderBlock(block: Block) {
  return block.type === "paragraph" && block.content.every((node) => node.t === "text" || node.t === "br" || node.t === "strong" || node.t === "em") && PLACEHOLDER.test(inlineText(block.content));
}

// Authors sometimes put the entire notice in the heading. A warning or a
// sentence still carries information when the section has no paragraph.
const STANDALONE_NOTICE = /(?:^|\s)(?:advarsel|fare|stengt|avstengt|forbudt|dykkeforbud|farlig|ingen adgang|ikke tillatt|privat område|er|har|kan|må|skal)(?:[\s.:!,]|$)/iu;

/** Remove placeholder-only text ("Trenger info") and empty "== Film ==" stubs. */
function pruneEmptySections(blocks: Block[]): Block[] {
  const withoutPlaceholders = blocks.filter((block, index) => {
    if (!isPlaceholderBlock(block)) return true;
    // Keep placeholder-looking text only when it sits among real content.
    let start = index;
    while (start > 0 && blocks[start - 1].type !== "heading") start -= 1;
    let end = index;
    while (end + 1 < blocks.length && blocks[end + 1].type !== "heading") end += 1;
    return blocks.slice(start, end + 1).some((other) => other !== block && !isPlaceholderBlock(other));
  });

  const result: Block[] = [];
  for (let index = 0; index < withoutPlaceholders.length; index += 1) {
    const block = withoutPlaceholders[index];
    if (block.type !== "heading") {
      result.push(block);
      continue;
    }
    let hasContent = false;
    for (let next = index + 1; next < withoutPlaceholders.length; next += 1) {
      const candidate = withoutPlaceholders[next];
      if (candidate.type === "heading") {
        if ((headingDepth.get(candidate) ?? candidate.level) <= (headingDepth.get(block) ?? block.level)) break;
        continue;
      }
      if (candidate.type === "references") continue;
      hasContent = true;
      break;
    }
    if (hasContent || STANDALONE_NOTICE.test(block.text)) result.push(block);
  }
  return result;
}

/** Turn runs of two or more standalone images into a gallery. */
function mergeImageRuns(blocks: Block[]): Block[] {
  const result: Block[] = [];
  let run: ImageBlock[] = [];
  const flush = () => {
    if (run.length >= 2) result.push({ type: "gallery", images: run.map((block) => block.image) });
    else result.push(...run);
    run = [];
  };
  for (const block of blocks) {
    if (block.type === "image") {
      run.push(block);
      continue;
    }
    flush();
    result.push(block);
  }
  flush();
  return result;
}

function assignHeadingIds(blocks: Block[]) {
  const used = new Map<string, number>();
  for (const block of blocks) {
    if (block.type !== "heading") continue;
    const base = slugifyHeading(block.text);
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    block.id = count === 0 ? base : `${base}-${count + 1}`;
  }
}

function collectImageFiles(blocks: Block[]): string[] {
  const files: string[] = [];
  for (const block of blocks) {
    if (block.type === "image") files.push(block.image.file);
    if (block.type === "gallery") files.push(...block.images.map((image) => image.file));
  }
  return files;
}
