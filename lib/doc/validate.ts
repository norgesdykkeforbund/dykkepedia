/**
 * Check a page document sent by a browser before it is saved or previewed.
 *
 * The renderer trusts stored documents (it turns them into React elements
 * and links), so everything that arrives is rebuilt here from known parts:
 * text, formatting, safe links, lists, subheadings, rules, footnotes,
 * pictures, galleries, tables, formulas and videos (docs/full-editing.md).
 * Nothing that decides what a reader's browser loads comes from the browser
 * that sent it:
 * - a picture from the archive is known by its stored path; its file name
 *   and size come from the page being edited or the archive's index
 *   (`ctx.archivePicture`), and one the archive does not have is refused;
 * - a picture uploaded in the editor (`ImageRef.upload`) is accepted when the
 *   server knows it may be used (`ctx.uploads`), and its size and «Foto»
 *   name come from the stored picture;
 * - the page's main picture is either of those, the same way (`mainPicture`);
 * - a formula's MathML is built here from its LaTeX (lib/doc/math.ts);
 * - a video is kept by its id only.
 * Captions, table cells and the rest are text, checked like any text.
 *
 * What the version being edited already has passes as it is: an old page
 * may hold values today's rules would refuse (a long phone field, a link
 * without https), and saving a typo fix elsewhere must not fail or change
 * them. Only new or changed values are checked.
 */
import { isLogoPosition } from "@/lib/ndf-logo";
import { ABOUT_SLUG } from "@/lib/wiki-namespaces";
import { LEVEL_ORDER, type CmasLevel } from "@/lib/cmas";
import type { DepthRange, Fact, ImageInfo, Tag, WreckFacts } from "@/lib/content/types";
import { type Block, type ImageRef, type Inline, type LinkKind, type ListBlock, MAX_TEX_LENGTH } from "@/lib/doc/model";
import { type DocFields, type PageDoc, DOC_VERSION, bodyKind, SECTION_OUTLINES, insideNorway } from "@/lib/doc/page-doc";
import { mathInline } from "@/lib/doc/math";
import { type LockedBlock, lockedKey } from "@/lib/doc/tiptap";
import { type UsablePicture, uploadId } from "@/lib/doc/uploads";
import { TAG_LABEL } from "@/lib/labels";

export class InvalidDoc extends Error {}

export type ValidateContext = {
  slug?: string;
  /** The version being edited, or a new empty page for a new place. */
  base: PageDoc;
  /** A link target → slug of an existing page, or null. */
  resolvePage: (target: string) => string | null;
  /** Stored media paths that exist. */
  mediaPaths: Set<string>;
  /**
   * Uploaded pictures this save may use, by id (lib/page-pictures.ts
   * `usablePictures`, looked up from `uploadIdsIn` of the document sent).
   * Empty where nothing can be uploaded (a new page, the content check).
   */
  uploads: ReadonlyMap<number, UsablePicture>;
  /** A picture in the archive by its stored path: its file name and size; null when there is none (lib/content/load.ts). */
  archivePicture: (path: string) => ArchivePicture | null;
};

/** What the archive knows of a picture (`ImageRef`'s file name and size). */
export type ArchivePicture = { file: string; width: number; height: number };

const fail = (message: string): never => {
  throw new InvalidDoc(message);
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function str(value: unknown, max: number, what: string): string {
  if (typeof value !== "string") fail(`Ugyldig ${what}.`);
  const text = (value as string).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
  if (text.length > max) fail(`${what[0].toUpperCase()}${what.slice(1)} er for lang.`);
  return text;
}

const optStr = (value: unknown, max: number, what: string) => (value === null || value === undefined || value === "" ? null : str(value, max, what).trim() || null);

function num(value: unknown, min: number, max: number, what: string): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) fail(`Ugyldig ${what}.`);
  return value as number;
}

const bool = (value: unknown) => value === true;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function arr(value: unknown, max: number, what: string): unknown[] {
  if (!Array.isArray(value)) fail(`Ugyldig ${what}.`);
  if ((value as unknown[]).length > max) fail(`For mange ${what}.`);
  return value as unknown[];
}

export function safeUrl(value: string, protocols = ["http:", "https:", "mailto:", "tel:"]): string | null {
  try {
    const url = new URL(value.trim());
    return protocols.includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

const LINK_KINDS = new Set<LinkKind>(["page", "category", "external", "media"]);

export function validateDoc(input: unknown, ctx: ValidateContext): PageDoc {
  if (!isObject(input) || input.v !== DOC_VERSION) fail("Ugyldig side.");
  const doc = input as Record<string, unknown>;
  const { base } = ctx;
  const kind = base.kind;
  const notesIn = arr(doc.notes ?? [], 500, "fotnoter");
  const noteCount = notesIn.length;

  const mathKeys = new Set<string>();
  const collectMath = (value: unknown) => {
    JSON.stringify(value, (_key, item) => {
      if (isObject(item) && item.t === "math") mathKeys.add(JSON.stringify(item));
      return item;
    });
  };
  collectMath(base);

  const linkKey = (kind: unknown, href: unknown) => `${String(kind)}\u0000${String(href)}`;
  const baseLinks = new Set<string>();
  JSON.stringify(base, (_key, item) => {
    if (isObject(item) && item.t === "link") baseLinks.add(linkKey(item.kind, item.href));
    return item;
  });

  const inline = (value: unknown, depth = 0, allowRefs = true): Inline[] => {
    if (depth > 8) fail("Teksten er for dypt nøstet.");
    const out: Inline[] = [];
    for (const node of arr(value, 5000, "tekstdeler")) {
      if (!isObject(node)) fail("Ugyldig tekst.");
      const n = node as Record<string, unknown>;
      switch (n.t) {
        case "text":
          out.push({ t: "text", v: str(n.v, 50_000, "tekst") });
          break;
        case "code":
          out.push({ t: "code", v: str(n.v, 5000, "kode") });
          break;
        case "br":
          out.push({ t: "br" });
          break;
        case "strong":
        case "em":
        case "sup":
        case "sub":
          out.push({ t: n.t, c: inline(n.c, depth + 1, allowRefs) });
          break;
        case "ref": {
          if (!allowRefs) fail("En fotnote kan ikke ha egne fotnoter.");
          const number = n.n;
          if (typeof number !== "number" || !Number.isInteger(number) || number < 1 || number > noteCount) fail("Ugyldig fotnote.");
          out.push({ t: "ref", n: number as number });
          break;
        }
        case "link": {
          const children = inline(n.c, depth + 1, allowRefs);
          const linkKind = n.kind as LinkKind;
          if (!LINK_KINDS.has(linkKind)) fail("Ugyldig lenke.");
          const href = str(n.href, 2000, "lenke");
          let target: string | null = null;
          if (baseLinks.has(linkKey(linkKind, href))) target = href;
          else if (linkKind === "external") target = safeUrl(href.trim());
          else if (linkKind === "page") target = ctx.resolvePage(href.trim());
          else if (linkKind === "category") target = href && !/[<>]/.test(href) && href.length <= 200 ? href : null;
          else target = ctx.mediaPaths.has(href) ? href : null;
          // A link that leads nowhere keeps its text.
          if (target === null) out.push(...children);
          else out.push({ t: "link", kind: linkKind, href: target, c: children });
          break;
        }
        case "math": {
          // A formula the page has passes as it is; any other is built here from its LaTeX.
          if (mathKeys.has(JSON.stringify(n))) {
            out.push(n as Inline);
            break;
          }
          const tex = str(n.tex, MAX_TEX_LENGTH, "formel").trim();
          if (!tex) break;
          const formula = mathInline(tex);
          if (!formula.tree) fail(`Formelen «${tex.length > 40 ? `${tex.slice(0, 40)}…` : tex}» kan ikke leses.`);
          out.push(formula);
          break;
        }
        default:
          fail("Ugyldig tekst.");
      }
    }
    return out;
  };

  const optInline = (value: unknown) => {
    if (value === null || value === undefined) return null;
    const result = inline(value);
    return result.length > 0 ? result : null;
  };

  // Pictures, galleries and tables the page has pass as they are, so an old one saves unchanged.
  const keptBlocks = new Set<string>();
  // The page's own archive pictures, by path: their file name and size as stored.
  const basePictures = new Map<string, ArchivePicture>();
  for (const section of base.sections)
    for (const block of section.blocks) {
      if (["image", "gallery", "table", "pre"].includes(block.type)) keptBlocks.add(lockedKey(block as LockedBlock, base.notes));
      const images = block.type === "image" ? [block.image] : block.type === "gallery" ? block.images : [];
      for (const image of images) if (image.src && image.width && image.height && !basePictures.has(image.src)) basePictures.set(image.src, { file: image.file, width: image.width, height: image.height });
    }

  const headingLevels = bodyKind(base) === "article" ? [2, 3, 4] : [3, 4];
  const notes = notesIn.map((note) => inline(note, 0, false));

  /** An uploaded picture, rebuilt from what is stored; only its caption and description come from the browser. */
  const uploaded = (value: unknown): ImageRef => {
    const id = uploadId(value)!;
    const stored = ctx.uploads.get(id) ?? fail("Fant ikke et av bildene du la inn. Last det opp igjen.");
    const image = value as Record<string, unknown>;
    const caption = optInline(image.caption);
    const alt = optStr(image.alt, 300, "bildebeskrivelse");
    return { file: `side-${id}.jpg`, upload: id, width: stored.width, height: stored.height, credit: stored.credit, ...(caption ? { caption } : {}), ...(alt ? { alt } : {}) };
  };

  /** A block the page has, unchanged (footnotes compared by their text): a copy of it; otherwise null. */
  const kept = (b: Record<string, unknown>): Block | null => (keptBlocks.has(lockedKey(b as unknown as LockedBlock, notes)) ? (JSON.parse(JSON.stringify(b)) as Block) : null);

  /** A picture from the archive, known by its stored path; its file name and size are the page's or the archive's. */
  const archived = (value: unknown): ImageRef => {
    if (!isObject(value) || typeof value.src !== "string") return fail("Ugyldig bilde.");
    const src = value.src;
    const known = basePictures.get(src) ?? ctx.archivePicture(src) ?? fail("Fant ikke bildet i bildearkivet.");
    const caption = optInline(value.caption);
    const alt = optStr(value.alt, 300, "bildebeskrivelse");
    return { file: known.file, ...(caption ? { caption } : {}), ...(alt ? { alt } : {}), src, width: known.width, height: known.height };
  };

  const picture = (value: unknown): ImageRef => (uploadId(value) !== null ? uploaded(value) : archived(value));

  const gallery = (b: Record<string, unknown>): Block => {
    const images = arr(b.images, 200, "bilder i galleriet").map(picture);
    if (images.length === 0) fail("Et galleri må ha minst ett bilde.");
    const caption = optInline(b.caption);
    return caption ? { type: "gallery", images, caption } : { type: "gallery", images };
  };

  const span = (value: unknown, max: number, what: string): number | null => {
    const count = num(value ?? null, 1, max, what);
    if (count !== null && !Number.isInteger(count)) fail(`Ugyldig ${what}.`);
    return count !== null && count > 1 ? count : null;
  };

  const table = (b: Record<string, unknown>): Block => {
    const rows = arr(b.rows, 500, "tabellrader").map((row) =>
      arr(row, 50, "tabellceller").map((cell) => {
        if (!isObject(cell)) return fail("Ugyldig tabellcelle.");
        const colspan = span(cell.colspan, 50, "kolonnebredde");
        const rowspan = span(cell.rowspan, 500, "radhøyde");
        return { header: bool(cell.header), content: inline(cell.content), ...(colspan ? { colspan } : {}), ...(rowspan ? { rowspan } : {}) };
      })
    );
    if (rows.every((row) => row.length === 0)) fail("Tabellen er tom.");
    const caption = optInline(b.caption);
    return caption ? { type: "table", caption, rows } : { type: "table", rows };
  };

  const list = (value: Record<string, unknown>, depth: number): ListBlock => {
    if (depth > 6) fail("Listen er for dypt nøstet.");
    return {
      type: "list",
      ordered: bool(value.ordered),
      items: arr(value.items, 1000, "punkter").map((item) => {
        if (!isObject(item)) fail("Ugyldig punkt.");
        const entry = item as Record<string, unknown>;
        return {
          content: inline(entry.content),
          children: arr(entry.children ?? [], 50, "underlister").map((child) => (isObject(child) && child.type === "list" ? list(child, depth + 1) : fail("Ugyldig liste."))),
        };
      }),
    };
  };

  const block = (value: unknown): Block => {
    if (!isObject(value)) fail("Ugyldig avsnitt.");
    const b = value as Record<string, unknown>;
    switch (b.type) {
      case "paragraph": {
        const indent = num(b.indent ?? null, 0, 6, "innrykk");
        return indent ? { type: "paragraph", content: inline(b.content), indent } : { type: "paragraph", content: inline(b.content) };
      }
      case "heading": {
        if (!headingLevels.includes(b.level as number)) fail("Ugyldig overskrift.");
        return { type: "heading", level: b.level as 2 | 3 | 4, text: str(b.text, 300, "overskrift").trim(), id: "" };
      }
      case "list":
        return list(b, 0);
      case "hr":
        return { type: "hr" };
      case "youtube":
        return /^[A-Za-z0-9_-]{6,20}$/.test(String(b.id)) ? { type: "youtube", id: String(b.id) } : fail("Ugyldig YouTube-video.");
      case "vimeo":
        return /^\d{3,12}$/.test(String(b.id)) ? { type: "vimeo", id: String(b.id) } : fail("Ugyldig Vimeo-video.");
      case "sketchfab":
        return /^[0-9a-f]{32}$/.test(String(b.id)) ? { type: "sketchfab", id: String(b.id) } : fail("Ugyldig 3D-modell.");
      case "image": {
        const unchanged = kept(b);
        if (unchanged) return unchanged;
        const float = b.float === "left" || b.float === "right" ? b.float : "none";
        return { type: "image", image: picture(b.image), float, framed: bool(b.framed) };
      }
      case "gallery":
        return kept(b) ?? gallery(b);
      case "table":
        return kept(b) ?? table(b);
      case "pre":
        return kept(b) ?? { type: "pre", text: str(b.text, 20_000, "forhåndsformatert tekst") };
      default:
        return fail("Ugyldig avsnitt.");
    }
  };

  const sectionsIn = arr(doc.sections, 20, "seksjoner");
  // A stale editor must not silently replace the body with an empty section.
  const freeBody = bodyKind(base) === "article";
  const hasText = sectionsIn.some((section) => isObject(section) && section.key === "tekst");
  if (kind !== "article" && (freeBody !== hasText || (freeBody && sectionsIn.length !== 1))) {
    fail("Siden har endret oppsett. Last siden på nytt.");
  }
  const sections = SECTION_OUTLINES[bodyKind(base)].map((def) => {
    const found = sectionsIn.find((section) => isObject(section) && section.key === def.key) as Record<string, unknown> | undefined;
    return { key: def.key, blocks: found ? arr(found.blocks, 2000, "avsnitt").map(block).filter((item) => !(item.type === "heading" && !item.text)) : [] };
  });

  /**
   * The page's main picture: the one it has, as it is; or one from the archive
   * or an upload, rebuilt like a picture in the text. Only its description
   * (`alt`) is the browser's.
   */
  const mainPicture = (value: unknown): ImageInfo | null => {
    if (value === null || value === undefined) return null;
    if (!isObject(value)) return fail("Ugyldig bilde.");
    if (base.fields.image && same(value, base.fields.image)) return base.fields.image;
    const alt = optStr(value.alt, 300, "bildebeskrivelse") ?? "";
    if (uploadId(value) !== null) {
      const { upload, width, height, credit } = uploaded(value);
      return { upload: upload!, credit: credit ?? "", width: width!, height: height!, alt };
    }
    const { src, width, height } = archived(value);
    return { src: src!, width: width!, height: height!, alt };
  };

  const fields = validateFields(doc.fields, base.fields, optInline, inline, mainPicture);
  if (isObject(doc.fields) && doc.fields.ndfLogo !== undefined) {
    const position = doc.fields.ndfLogo;
    if (ctx.slug !== ABOUT_SLUG || !isLogoPosition(position)) return fail("Ugyldig plassering av NDF-logoen.");
    fields.ndfLogo = position;
  } else if (base.fields.ndfLogo) {
    fields.ndfLogo = base.fields.ndfLogo;
  }
  const moved = fields.lat !== base.fields.lat || fields.lon !== base.fields.lon;
  if (moved && fields.lat !== null && fields.lon !== null && !insideNorway(fields.lat, fields.lon) && !fields.tags.includes("abroad")) {
    fail("Posisjonen er utenfor Norge. Kryss av for «Utlandet» hvis stedet ligger i utlandet.");
  }

  return { v: DOC_VERSION, kind, title: base.title, fields, sections, notes };
}

const TAGS = new Set(Object.keys(TAG_LABEL));

function validateFields(
  input: unknown,
  base: DocFields,
  optInline: (value: unknown) => Inline[] | null,
  inline: (value: unknown) => Inline[],
  mainPicture: (value: unknown) => ImageInfo | null
): DocFields {
  if (!isObject(input)) fail("Ugyldige fakta.");
  const f = input as Record<string, unknown>;

  const lat = num(f.lat, -90, 90, "breddegrad");
  const lon = num(f.lon, -180, 180, "lengdegrad");
  if ((lat === null) !== (lon === null)) fail("Posisjonen mangler bredde- eller lengdegrad.");

  const image = mainPicture(f.image);

  // Unchanged facts pass as they are (see the top of this file).
  const kept = <K extends keyof DocFields>(key: K): boolean => same(f[key] ?? null, base[key]);

  let level = null;
  if (kept("level")) level = base.level;
  else if (isObject(f.level)) {
    const levels = arr(f.level.levels, 6, "nivåer").filter((item): item is CmasLevel => LEVEL_ORDER.includes(item as CmasLevel));
    const sorted = LEVEL_ORDER.filter((item) => levels.includes(item));
    level = { levels: sorted, min: sorted[0] ?? null, raw: optStr(f.level.raw, 200, "nivå"), conflict: false };
    if (sorted.length === 0 && !level.raw) level = null;
  }

  let depth: DepthRange | null = null;
  if (kept("depth")) depth = base.depth;
  else if (isObject(f.depth)) {
    const min = num(f.depth.min, 0, 2000, "dybde");
    const max = num(f.depth.max, 0, 2000, "dybde");
    if (min !== null && max !== null && min > max) fail("Grunnest kan ikke være dypere enn dypest.");
    depth = { min, max, open: bool(f.depth.open), raw: optStr(f.depth.raw, 200, "dybde") ?? "" };
    if (min === null && max === null && !depth.open && !depth.raw) depth = null;
  }

  let access = null;
  if (kept("access")) access = base.access;
  else if (isObject(f.access)) {
    access = { shore: bool(f.access.shore), boat: bool(f.access.boat), raw: optStr(f.access.raw, 200, "adkomst") ?? "" };
    if (!access.shore && !access.boat && !access.raw) access = null;
  }

  let wreck: WreckFacts | null = null;
  if (kept("wreck")) wreck = base.wreck;
  else if (isObject(f.wreck)) {
    const w = f.wreck;
    wreck = {
      vesselType: optStr(w.vesselType, 200, "skipstype"),
      built: num(w.built, 0, 3000, "byggeår"),
      sunk: optStr(w.sunk, 200, "forlis"),
      sunkYear: num(w.sunkYear, 0, 3000, "forlisår"),
      lengthM: num(w.lengthM, 0, 1000, "lengde"),
      beamM: num(w.beamM, 0, 500, "bredde"),
      draughtM: num(w.draughtM, 0, 100, "dypgående"),
      tonnage: optStr(w.tonnage, 200, "tonnasje"),
    };
  }

  let gas = null;
  if (kept("gas")) gas = base.gas;
  else if (isObject(f.gas)) {
    const g = f.gas;
    gas = { air: bool(g.air), nitrox: bool(g.nitrox), trimix: bool(g.trimix), argon: bool(g.argon), continuous: bool(g.continuous), notes: optStr(g.notes, 500, "gassmerknad") };
    if (!gas.air && !gas.nitrox && !gas.trimix && !gas.argon && !gas.continuous && !gas.notes) gas = null;
  }

  let contact = null;
  if (kept("contact")) contact = base.contact;
  else if (isObject(f.contact)) {
    const c = f.contact;
    const web = (value: unknown, what: string) => {
      const text = optStr(value, 500, what);
      return text === null ? null : (safeUrl(text, ["http:", "https:"]) ?? fail(`Ugyldig ${what}. Skriv hele adressen, med https://.`));
    };
    contact = {
      website: web(c.website, "nettside"),
      facebook: web(c.facebook, "Facebook-lenke"),
      phone: optStr(c.phone, 60, "telefon"),
      email: optStr(c.email, 200, "e-post"),
      visitAddress: optStr(c.visitAddress, 300, "besøksadresse"),
      postAddress: optStr(c.postAddress, 300, "postadresse"),
      orgNumber: optStr(c.orgNumber, 30, "organisasjonsnummer"),
    };
    if (Object.values(contact).every((value) => value === null)) contact = null;
  }

  const facts: Fact[] = arr(f.facts ?? [], 100, "fakta").flatMap((item) => {
    if (!isObject(item)) return fail("Ugyldig faktum.");
    const label = str(item.label, 100, "faktanavn").trim();
    const value = inline(item.value);
    if (!label || value.length === 0) return [];
    const key = optStr(item.key, 60, "faktanøkkel") ?? label.toLocaleLowerCase("nb-NO");
    return [{ key, label, value }];
  });

  return {
    lat,
    lon,
    image,
    imageCaption: image || kept("imageCaption") ? optInline(f.imageCaption) : null,
    level,
    depth,
    access,
    parking: optInline(f.parking),
    notes: optInline(f.notes),
    life: arr(f.life ?? [], 100, "arter").map((item) => str(item, 100, "art").trim()).filter(Boolean),
    wreck,
    gas,
    contact,
    openingHours: arr(f.openingHours ?? [], 20, "åpningstider").flatMap((item) => {
      if (!isObject(item)) return fail("Ugyldig åpningstid.");
      const label = str(item.label, 60, "dag").trim();
      const value = str(item.value, 200, "åpningstid").trim();
      return label && value ? [{ label, value }] : [];
    }),
    facts,
    tags: [...new Set(arr(f.tags ?? [], 30, "merker").filter((tag): tag is Tag => typeof tag === "string" && (TAGS.has(tag) || base.tags.includes(tag as Tag))))].sort(),
    categories: base.categories,
    infoboxType: base.infoboxType,
  };
}
