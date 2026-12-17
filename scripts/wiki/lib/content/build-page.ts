/**
 * Turn one page of wikitext into the structured records the app renders.
 *
 * Shared by `scripts/build-content.ts` (the whole archive, at build time) and
 * the edit API (one page, when someone saves). Everything that needs the
 * database or the file system comes in through `PageContext`, so this module
 * runs the same in both places.
 */
import type { ArchiveImageInfo, ArticleSummary, EntryDetail, EntryKind, EntrySummary, Fact, PageKind } from "@/lib/content/types";
import {
  classifyInfobox,
  deriveTags,
  makeExcerpt,
  normalizeKey,
  parseAccess,
  parseContact,
  parseCoordinates,
  parseDepth,
  parseGas,
  parseLevel,
  parseList,
  parseWreck,
  plainText,
} from "./normalize";
import { HANDLED_FIELDS, OPENING_HOURS_FIELDS, fieldLabel } from "@/lib/labels";
import { extractInfobox } from "../wikitext/infobox";
import { inlineText, parseInline } from "../wikitext/inline";
import { parseWikiText } from "../wikitext/parse";
import { replaceTemplates } from "../wikitext/scan";
import type { Block, ImageRef, Inline } from "../wikitext/types";

export type PageSource = { slug: string; title: string; raw: string; updated: string | null };

export type PageContext = {
  /** Title or link target → slug of an existing page, following redirects. */
  resolvePage: (title: string) => string | null;
  /** File name as written in wikitext → stored media path. */
  resolveMedia: (file: string) => string | null;
  /** Stored media path → pixel size, or null when it is not a readable image. */
  sizeOf: (mediaPath: string) => { width: number; height: number } | null;
  /** Links into the other namespaces shown (see ParseOptions); left out for main pages. */
  resolveNamespaced?: (target: string) => string | null | undefined;
};

export type BuiltPage = {
  detail: EntryDetail;
  /** Set for dive sites, wrecks, clubs and shops. */
  entry: EntrySummary | null;
  /** Set for articles, except the front page. */
  article: ArticleSummary | null;
  images: { resolved: number; missing: number };
  /** Coordinates came from the free-text `gps` field rather than `posisjon`. */
  fromGps: boolean;
  /** Coordinates outside Norway on a page not marked as abroad; not used. */
  rejected: { lat: number; lon: number } | null;
};

export const isRedirect = (raw: string) => /^#(redirect|omdiriger)/i.test(raw.trim());

export function buildPage(source: PageSource, ctx: PageContext): BuiltPage {
  const images = { resolved: 0, missing: 0 };

  const imageInfo = (file: string, alt: string): ArchiveImageInfo | null => {
    const mediaPath = ctx.resolveMedia(file);
    if (!mediaPath) return null;
    const size = ctx.sizeOf(mediaPath);
    return size ? { src: mediaPath, width: size.width, height: size.height, alt } : null;
  };

  /**
   * Attach media paths and dimensions to every image. A picture the archive
   * does not have is dropped, but its caption stays, as a line saying so.
   */
  const missingLines = new Set<Block>();
  const missingSaid = new Set<string>();
  /** The line for a missing picture's caption, unless the page already says the same one (a credit under each picture). */
  const missingLine = (caption: Inline[] | null | undefined, file?: string): Block[] => {
    if (!caption?.length || missingSaid.has(inlineText(caption))) return [];
    missingSaid.add(inlineText(caption));
    const note = missingPicture(caption, file);
    missingLines.add(note);
    return [note];
  };
  const resolveImages = (blocks: Block[]): Block[] => {
    const fill = (ref: ImageRef): ImageRef | null => {
      const info = imageInfo(ref.file, ref.alt ?? "");
      if (!info) {
        images.missing += 1;
        return null;
      }
      images.resolved += 1;
      return { ...ref, src: info.src, width: info.width, height: info.height };
    };
    return blocks.flatMap((block): Block[] => {
      if (block.type === "image") {
        const image = fill(block.image);
        return image ? [{ ...block, image }] : missingLine(block.image.caption);
      }
      if (block.type === "gallery") {
        const filled = block.images.map((ref) => ({ ref, image: fill(ref) }));
        const kept = filled.flatMap(({ image }) => (image ? [image] : []));
        const notes = filled.flatMap(({ ref, image }) => (image ? [] : missingLine(ref.caption, ref.file)));
        if (kept.length === 0) return notes;
        if (kept.length === 1) return [{ type: "image", image: kept[0], float: "none", framed: Boolean(kept[0].caption) }, ...notes];
        return [{ ...block, images: kept }, ...notes];
      }
      return [block];
    });
  };

  const infobox = extractInfobox(source.raw);
  const fields = infobox?.fields ?? {};
  const kind: PageKind = classifyInfobox(infobox?.type ?? null);
  const doc = parseWikiText(laterInfoboxes(source.raw), { title: source.title, resolvePage: ctx.resolvePage, resolveMedia: ctx.resolveMedia, resolveNamespaced: ctx.resolveNamespaced });
  const blocks = resolveImages(doc.blocks);
  const categories = doc.categories;

  let fromGps = false;
  let rejected: BuiltPage["rejected"] = null;
  let coordinates = parseCoordinates(fields.posisjon);
  if (!coordinates && fields.gps) {
    coordinates = parseCoordinates(fields.gps);
    fromGps = coordinates !== null;
  }
  const abroad = deriveTags(kind, categories, null).includes("abroad");
  if (coordinates && !abroad && !insideNorway(coordinates.lat, coordinates.lon)) {
    rejected = coordinates;
    coordinates = null;
  }

  // `bilde` is a file name, or now and then picture links: the first is the
  // page's picture, any more go at the top of the text (Håkonshella).
  const heroLinks = [...(fields.bilde ?? "").matchAll(/\[\[\s*(?:fil|file|bilde|image)\s*:([^|\]]+)/gi)].map((match) => match[1].trim());
  const heroFile = heroLinks[0] ?? (fields.bilde ? plainText(fields.bilde).replace(/^(fil|file|bilde|image):/i, "") : null);
  const moreHeroes = resolveImages(heroLinks.slice(1).map((file): Block => ({ type: "image", image: { file, alt: source.title }, float: "none", framed: false })));
  blocks.unshift(...moreHeroes);
  /** Infobox values are inline wikitext with the odd <br> or <code> wrapper. */
  const fieldInline = (value: string) => parseInline(value.replace(/<br\s*[\\/]?\s*>/gi, "\u0003").replace(/<\/?code>/gi, ""), { nowiki: [], resolvePage: ctx.resolvePage, resolveNamespaced: ctx.resolveNamespaced });
  const caption = fields.bildetekst ? fieldInline(fields.bildetekst) : null;
  const bodyImages = blocks.flatMap((block) => (block.type === "image" ? [block.image] : block.type === "gallery" ? block.images : []));
  const firstBodyImage = bodyImages[0];
  const hero = heroFile ? imageInfo(heroFile, caption ? inlineText(caption) : source.title) : null;
  const image =
    hero ??
    (firstBodyImage?.src && firstBodyImage.width && firstBodyImage.height
      ? { src: firstBodyImage.src, width: firstBodyImage.width, height: firstBodyImage.height, alt: firstBodyImage.alt ?? source.title }
      : null);
  // The infobox's caption belongs to its picture; when the archive lacks that, the caption says so in the text.
  const heroMissing = Boolean(heroFile && !hero && caption?.length);
  if (heroMissing) {
    const firstHeading = blocks.findIndex((block) => block.type === "heading" && block.level === 2);
    blocks.splice(firstHeading < 0 ? blocks.length : firstHeading, 0, ...missingLine(caption));
  } else if (!image && caption?.length) {
    // Some authors used bildetekst as their only description, with no
    // picture at all. Keep it visible and editable in the introduction.
    blocks.unshift({ type: "paragraph", content: caption });
  }
  // The page's summary is its first longer paragraph: a line about a missing
  // picture above it moves to just below it, beside where the picture stood.
  const summary = blocks.findIndex((block) => block.type === "paragraph" && !missingLines.has(block) && inlineText(block.content).length > 40);
  if (summary >= 0) {
    const early = blocks.slice(0, summary).filter((block) => missingLines.has(block));
    const rest = blocks.filter((block) => !early.includes(block));
    rest.splice(rest.indexOf(blocks[summary]) + 1, 0, ...early);
    blocks.splice(0, blocks.length, ...rest);
  }
  // A place page shows its picture at the top and leaves it out of the text
  // (components/detail/entry-view.tsx), so the caption it had there goes with it.
  const bodyCaption = kind !== "article" && image ? bodyImages.find((ref) => ref.src === image.src && ref.caption?.length)?.caption : undefined;
  const ownCaption = heroMissing || !image ? null : caption;
  const imageCaption = joinCaptions(ownCaption, bodyCaption ?? null);

  // Articles have no contact sidebar. Keep the organisation's public
  // details in an editable, dated table. Leave private contacts out.
  if (kind === "article" && infobox?.type.includes("organisasjon")) {
    const rows = ["besokadresse", "postadresse", "tlf", "fax", "www", "facebook", "orgnr"]
      .filter(key => fields[key] && !fields[key].includes("@"))
      .map(key => [
        { header: true, content: [{ t: "text" as const, v: fieldLabel(key, kind) }] },
        { header: false, content: fieldInline(fields[key]) },
      ]);
    const year = source.updated?.slice(0, 4);
    if (rows.length) {
      const heading = year ? `Kontaktopplysninger (${year})` : "Kontaktopplysninger";
      // A captioned table is read-only in the editor. Use a spanning header.
      blocks.push({ type: "table", rows: [[{ header: true, content: [{ t: "text", v: heading }], colspan: 2 }], ...rows] });
    }
  }

  const isSite = kind === "dive_site" || kind === "wreck";
  const level = isSite ? parseLevel(fields["nivå"], categories) : null;
  const depthSource = kind === "wreck" ? fields.dykkedybde : (fields.dybde ?? fields.dykkedybde);
  const depth = isSite ? parseDepth(depthSource, kind) : null;
  const access = isSite ? parseAccess(fields.tilgjengelighet, categories) : null;
  const gas = kind === "club" || kind === "shop" ? parseGas(fields, categories) : null;
  const tags = deriveTags(kind, categories, gas, [fields.tilgjengelighet, fields.merknader, fields.parkering]);
  // Some archived entries used the website field to announce a closure.
  if ((kind === "shop" || kind === "club") && /^(?:(?:bedriften|butikken|klubben) (?:er )?)?(?:konkurs|nedlagt|avviklet)\.?$/i.test(plainText(fields.www)) && !tags.includes("closed")) {
    tags.push("closed");
    tags.sort();
  }
  const paragraphs = blocks.flatMap((block) => (block.type === "paragraph" ? [inlineText(block.content)] : []));
  const excerpt = makeExcerpt(paragraphs);

  const facts: Fact[] = Object.entries(fields)
    .filter(([key, value]) => !HANDLED_FIELDS.has(key) && (key !== "navn" || namesMore(value, source.title)))
    .map(([key, value]) => ({ key, label: fieldLabel(key, kind), value: fieldInline(value) }))
    .filter((fact) => fact.value.length > 0 && !/^(ukjent|\?|-|n\/a)$/i.test(inlineText(fact.value)));

  const inlineField = (key: string): Inline[] | null => {
    if (!fields[key]) return null;
    const value = fieldInline(fields[key]);
    return value.length > 0 ? value : null;
  };

  const detail: EntryDetail = {
    slug: source.slug,
    title: source.title,
    kind,
    infoboxType: infobox?.type ?? null,
    image,
    imageCaption,
    level,
    depth,
    access,
    parking: inlineField("parkering"),
    notes: inlineField("merknader"),
    life: parseList(fields.liv),
    wreck: kind === "wreck" ? parseWreck(fields) : null,
    gas,
    contact: kind === "club" || kind === "shop" ? parseContact(fields) : null,
    openingHours: OPENING_HOURS_FIELDS.filter((key) => fields[key]).map((key) => ({ label: fieldLabel(key, kind), value: plainText(fields[key]) })),
    facts,
    blocks,
    categories,
    tags,
    lat: coordinates?.lat ?? null,
    lon: coordinates?.lon ?? null,
    updatedAt: source.updated,
    excerpt,
  };

  if (kind === "article") {
    const article: ArticleSummary | null =
      source.title === "Forside"
        ? null
        : { slug: source.slug, title: source.title, excerpt, theme: articleTheme(source.title, categories, tags), categories, updatedAt: source.updated, image };
    return { detail, entry: null, article, images, fromGps, rejected };
  }

  const entry: EntrySummary = {
    slug: source.slug,
    title: source.title,
    kind: kind as EntryKind,
    lat: detail.lat,
    lon: detail.lon,
    image,
    excerpt,
    level: level ? { levels: level.levels, min: level.min } : null,
    depth: depth ? { min: depth.min, max: depth.max, open: depth.open } : null,
    access: access ? { shore: access.shore, boat: access.boat } : null,
    tags,
    categories,
    updatedAt: source.updated,
    region: { county: null, municipality: null, source: null },
    travel: null,
  };
  return { detail, entry, article: null, images, fromGps, rejected };
}

/** In the text where a picture the archive lacks stood: its caption, said to be about a missing picture. */
export function missingPicture(caption: Inline[], file?: string): Block {
  const label = file && /\.(mp4|webm|ogv|mov)$/i.test(file) ? "Videoen mangler. " : "Bildet mangler: ";
  return { type: "paragraph", content: [{ t: "em", c: [{ t: "text", v: label }, ...caption] }] };
}

/**
 * A page's first infobox gives its facts. A later one (Byvrakene has one for
 * each of its two wrecks) goes into the text where it stood: its name in
 * bold, its picture, and its values as a list.
 */
function laterInfoboxes(raw: string): string {
  if ((raw.match(/\{\{\s*info(?:boks|box)\b/gi) ?? []).length < 2) return raw;
  let seen = 0;
  return replaceTemplates(raw, (inner) => {
    const box = /^\s*info(?:boks|box)\b/i.test(inner) ? extractInfobox(`{{${inner}}}`) : null;
    if (!box || seen++ === 0) return `{{${inner}}}`;
    const kind = classifyInfobox(box.type);
    const { navn, bilde, bildetekst, ...values } = box.fields;
    const lines = [
      navn ? `'''${navn}'''` : "",
      bilde ? `[[Fil:${plainText(bilde)}|thumb|${bildetekst ?? navn ?? ""}]]` : "",
      ...Object.entries(values)
        .filter(([, value]) => !/^(ukjent|\?|-|n\/a)?$/i.test(plainText(value)))
        .map(([key, value]) => `* ${fieldLabel(key, kind)}: ${value}`),
    ];
    return `\n${lines.filter(Boolean).join("\n")}\n`;
  });
}

/** The infobox's name says more than the page's title: "D/S Lyngen" on Lyngen, "Focke-Wulf Fw 190" on Messerschmitt_(Lyngvær). */
function namesMore(name: string, title: string): boolean {
  const words = (text: string) => text.toLocaleLowerCase("nb-NO").match(/[\p{L}\p{N}]+/gu) ?? [];
  const own = new Set(words(title));
  return words(plainText(name)).some((word) => !own.has(word));
}

/** Two captions of one picture, the second on its own line unless the first already says it. */
function joinCaptions(first: Inline[] | null, second: Inline[] | null): Inline[] | null {
  if (!first?.length) return second?.length ? second : null;
  if (!second?.length || inlineText(first).includes(inlineText(second))) return first;
  return [...first, { t: "br" }, ...second];
}

/** Mainland Norway, Svalbard and Jan Mayen, with some margin. */
export function insideNorway(lat: number, lon: number) {
  return lat >= 57.5 && lat <= 81.5 && lon >= -9.5 && lon <= 35;
}

export function articleTheme(title: string, categories: string[], tags: string[]): string {
  const keys = new Set(categories.map(normalizeKey));
  if (/^(vestlandet|østlandet|sørlandet|trøndelag|nord-norge|svalbard)$/i.test(title)) return "Regioner";
  if (keys.has("dykketeori")) return "Dykketeori";
  if (keys.has("dykketeknikk") || keys.has("grottedykk") || keys.has("trimix")) return "Dykketeknikk";
  if (keys.has("dykkeutstyr")) return "Utstyr";
  if (keys.has("oseanografi")) return "Havet";
  if (["dykkekurs", "organisasjon", "personer", "dykkefora", "dykkeblader", "dykkeguider"].some((key) => keys.has(key))) return "Miljø og organisasjoner";
  if (tags.includes("abroad")) return "Reisemål";
  if (keys.has("vrak")) return "Vrak";
  return "Annet";
}

/** The key MediaWiki uses to find a file: no namespace, spaces for underscores, any case. */
/**
 * A file name as a lookup key. Letters are composed (NFC) and direction marks
 * dropped: the archive stores some names decomposed (`å` as `a` + ring), and
 * some infoboxes have an invisible U+200E after the name. Compare keys only
 * with keys made the same way (`mediaKey`, or `.normalize("NFC")` on a
 * stored key); the stored media path is never changed.
 */
export function mediaKey(file: string) {
  let name = file;
  try {
    name = decodeURIComponent(file);
  } catch {
    // keep as is
  }
  return name
    .normalize("NFC")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/^(:?Fil|File|Bilde|Image):/i, "")
    .trim()
    .replaceAll("_", " ")
    .toLocaleLowerCase("nb-NO");
}
