/**
 * A page stores typed facts independently of its body. A single «tekst»
 * section preserves author-defined headings and order on articles and
 * imported places. New places start with a fixed outline.
 */
import type { LogoPosition } from "@/lib/ndf-logo";
import type {
  Access,
  ArticleSummary,
  Contact,
  DepthRange,
  EntryDetail,
  EntryKind,
  EntrySummary,
  Fact,
  GasInfo,
  ImageInfo,
  LevelInfo,
  PageKind,
  Tag,
  WreckFacts,
} from "@/lib/content/types";
import { type Block, type Inline, inlineText, slugifyHeading } from "@/lib/doc/model";

export const DOC_VERSION = 1;

export type DocFields = {
  /** Only present on /om when an administrator moves the federation logo. */
  ndfLogo?: LogoPosition;
  lat: number | null;
  lon: number | null;
  image: ImageInfo | null;
  imageCaption: Inline[] | null;
  level: LevelInfo | null;
  depth: DepthRange | null;
  access: Access | null;
  parking: Inline[] | null;
  notes: Inline[] | null;
  life: string[];
  wreck: WreckFacts | null;
  gas: GasInfo | null;
  contact: Contact | null;
  openingHours: Array<{ label: string; value: string }>;
  facts: Fact[];
  tags: Tag[];
  /** The wiki's categories. Not edited; they feed article themes and category links. */
  categories: string[];
  /** The wiki template the page was imported from, if any. Not edited. */
  infoboxType: string | null;
};

export type DocSection = { key: string; blocks: Block[] };

export type PageDoc = {
  v: typeof DOC_VERSION;
  kind: PageKind;
  title: string;
  fields: DocFields;
  /** In outline order, one per outline section, empty ones included. */
  sections: DocSection[];
  /** Footnotes. Text refers to them as `{ t: "ref", n }`, 1-based. */
  notes: Inline[][];
};

export type SectionDef = {
  key: string;
  /** Shown as the heading; empty for an article's single free section. */
  title: string;
  /** Shown in the empty editor. */
  hint: string;
  /** Imported headings that belong here, matched against the lower-cased heading. */
  match: RegExp | null;
};

const MEDIA: SectionDef = { key: "media", title: "Film og bilder", hint: "Lim inn en lenke til en video fra YouTube eller Vimeo.", match: /^(film|video|bilde|galleri)/ };
const OTHER: SectionDef = { key: "annet", title: "Annet", hint: "Det som ikke passer under de andre overskriftene.", match: null };
const LINKS: SectionDef = {
  key: "kilder",
  title: "Lenker og kilder",
  hint: "Lenker til mer informasjon, og kildene du har brukt.",
  match: /^(referanse|kilde|lenke|linker|eksterne lenker|se også|litteratur)/,
};

export const SECTION_OUTLINES: Record<PageKind, SectionDef[]> = {
  dive_site: [
    {
      key: "dykket",
      title: "Dykket",
      hint: "Hvordan er dykket? Bunn, dybder, retning og hva du ser.",
      match: /^(dykk|beskrivelse|om (dykket|stedet|plassen)|generelt)/,
    },
    {
      key: "adkomst",
      title: "Adkomst",
      hint: "Hvordan kommer man dit og ut i vannet? Parkering, sti, båtrampe.",
      match: /^(adkomst|atkomst|veibeskrivelse|kjørebeskrivelse|parkering|inngang|innstig)/,
    },
    { key: "dyreliv", title: "Dyreliv", hint: "Hva lever her?", match: /^(dyreliv|liv\b|fauna|flora|marint liv)/ },
    MEDIA,
    OTHER,
    LINKS,
  ],
  wreck: [
    { key: "historie", title: "Historie", hint: "Skipets historie og forliset.", match: /^(historie|historikk|forlis|skipet|bakgrunn|om (vraket|skipet))/ },
    { key: "dykket", title: "Dykket", hint: "Hvordan ligger vraket i dag, og hvordan er dykket?", match: /^(dykk|vraket i dag|tilstand|beskrivelse)/ },
    MEDIA,
    OTHER,
    LINKS,
  ],
  club: [
    { key: "om", title: "Om klubben", hint: "Hvem dere er, hvor dere holder til og hva dere driver med.", match: /^(info|om\b|historie|klubben|generelt|beskrivelse)/ },
    { key: "tilbud", title: "Tilbud", hint: "Luftfylling, kurs, turer og utleie.", match: /^(luftfylling|fylling|gass|kurs|dykketurer|turer|aktivitet|utleie|tilbud|klubbkveld|trening)/ },
    OTHER,
    LINKS,
  ],
  shop: [
    { key: "om", title: "Om butikken", hint: "Hva butikken selger og tilbyr.", match: /^(info|om\b|historie|butikken|generelt|beskrivelse)/ },
    {
      key: "tilbud",
      title: "Tilbud",
      hint: "Luftfylling, kurs, turer, verksted og utleie.",
      match: /^(luftfylling|fylling|gass|kurs|dykketurer|turer|verksted|service|utleie|tilbud|produkter|merker)/,
    },
    OTHER,
    LINKS,
  ],
  article: [{ key: "tekst", title: "", hint: "Skriv artikkelen her. Bruk overskrifter for å dele den opp.", match: null }],
};

export const emptyFields = (): DocFields => ({
  lat: null,
  lon: null,
  image: null,
  imageCaption: null,
  level: null,
  depth: null,
  access: null,
  parking: null,
  notes: null,
  life: [],
  wreck: null,
  gas: null,
  contact: null,
  openingHours: [],
  facts: [],
  tags: [],
  categories: [],
  infoboxType: null,
});

/** Use the stored document, never the incoming edit, to select the body schema. */
export function bodyKind(doc: PageDoc): PageKind {
  return doc.sections.length === 1 && doc.sections[0].key === "tekst" ? "article" : doc.kind;
}

/** A new, empty page of a kind. */
export function newDoc(kind: PageKind, title: string): PageDoc {
  return { v: DOC_VERSION, kind, title, fields: emptyFields(), sections: SECTION_OUTLINES[kind].map((def) => ({ key: def.key, blocks: [] })), notes: [] };
}

export function isPageDoc(value: unknown): value is PageDoc {
  return typeof value === "object" && value !== null && (value as PageDoc).v === DOC_VERSION && Array.isArray((value as PageDoc).sections);
}

/* Import ---------------------------------------------------------------------- */

/** The original fixed-outline conversion, also used to match pre-migration edits. */
export function fixedSections(kind: PageKind, title: string, body: Block[], keepNamedHeadings: boolean): DocSection[] {
  const outline = SECTION_OUTLINES[kind];
  const sections = outline.map((def) => ({ key: def.key, blocks: [] as Block[] }));
  const byKey = new Map(sections.map((section) => [section.key, section]));
  const first = sections[0];
  const other = byKey.get("annet")!;
  let target = first;
  let demote = false;
  for (const block of body) {
    if (block.type === "heading" && block.level === 2) {
      const key = block.text.toLocaleLowerCase("nb-NO").trim();
      const def = outline.find((candidate) => candidate.match?.test(key));
      target = def ? byKey.get(def.key)! : other;
      // A heading that matches a section is replaced by its fixed title;
      // any other becomes a subheading under "Annet".
      demote = true;
      if (def && !(keepNamedHeadings && saysMore(block.text, title))) continue;
      target.blocks.push({ ...block, level: 3 });
      continue;
    }
    if (block.type === "heading" && demote) {
      target.blocks.push({ ...block, level: Math.min(4, block.level + 1) as 3 | 4 });
      continue;
    }
    target.blocks.push(block);
  }
  return sections;
}

/**
 * Turn a page as the old wiki import rendered it into a document. Used once
 * for the archive (`scripts/migrate-to-docs.ts`) and for edits saved before
 * documents existed, which carry their rendered page in `detail_json`.
 *
 * With preserveOrder the body is kept intact. For fixed outlines,
 * text before the first heading goes to the first section. Text under a
 * second-level heading goes to the section the heading matches, and the
 * heading gives way to the section's title; text under a heading that matches
 * nothing goes to "Annet" under that heading made smaller, so nothing is lost.
 *
 * With `keepNamedHeadings` (reconstructing the previous fixed import)
 * a matching heading that says more than the section's name ("Bilder af René
 * B. Andersen", "Historien av Skovheim", "Dykkeplass B") stays too, made
 * smaller, at the top of its text in that section.
 */
export function docFromDetail(detail: EntryDetail, options: { keepNamedHeadings?: boolean; preserveOrder?: boolean } = {}): PageDoc {
  const kind = detail.kind;
  const notes = detail.blocks.find((block): block is Extract<Block, { type: "references" }> => block.type === "references")?.items ?? [];
  const body = detail.blocks.filter((block) => block.type !== "references");

  const sections = kind === "article" || options.preserveOrder
    ? [{ key: "tekst", blocks: body }]
    : fixedSections(kind, detail.title, body, !!options.keepNamedHeadings);

  // Footnotes whose marker the import lost (they sat in a heading) become a
  // list of sources, so their text stays on the page and in the editor.
  const used = new Set((JSON.stringify(detail).match(/"t":"ref","n":\d+/g) ?? []).map((match) => Number(match.split(":").pop())));
  const orphans = notes.filter((_, index) => !used.has(index + 1));
  if (orphans.length > 0) {
    const target = sections.find(section => section.key === "kilder") ?? sections[sections.length - 1];
    const sources: Block = { type: "list", ordered: false, items: orphans.map((content) => ({ content, children: [] })) };
    const heading = options.preserveOrder ? body.findIndex(block => block.type === "heading" && block.text === "Referanser") : -1;
    if (heading >= 0) {
      const next = body.findIndex((block, index) => index > heading && block.type === "heading");
      target.blocks.splice(next < 0 ? body.length : next, 0, sources);
    } else {
      if (options.preserveOrder) target.blocks.push({ type: "heading", level: 2, text: "Referanser", id: "referanser" });
      target.blocks.push(sources);
    }
  }

  return {
    v: DOC_VERSION,
    kind,
    title: detail.title,
    fields: {
      lat: detail.lat,
      lon: detail.lon,
      image: detail.image,
      imageCaption: detail.imageCaption,
      level: detail.level,
      depth: detail.depth,
      access: detail.access,
      parking: detail.parking,
      notes: detail.notes,
      life: detail.life,
      wreck: detail.wreck,
      gas: detail.gas,
      contact: detail.contact,
      openingHours: detail.openingHours,
      facts: detail.facts,
      tags: detail.tags,
      categories: detail.categories,
      infoboxType: detail.infoboxType,
    },
    sections,
    notes,
  };
}

/**
 * Words that only name a section ("Dykking", "Beskrivelse av dykkestedet",
 * "Linker/Referanser", "Om oss"); a heading of nothing else says no more
 * than the section's title.
 */
const SECTION_WORDS = new Set(
  (
    "av om og i på til med fra for the of from " +
    "dykk dykking dykkingen dykket dykkested dykkestedet dykkesteder dykkersted dykkeplass dykkeplassen dykkeplasser dykkplass dykkeforhold " +
    "beskrivelse plassen stedet generelt info informasjon bakgrunn bakgrunnsinformasjon " +
    "adkomst atkomst beliggenhet veibeskrivelse kjørebeskrivelse parkering inngang innstig " +
    "dyreliv liv fauna flora marint " +
    "film filmer video videoer videos bilde bilder bildene galleri kart " +
    "referanser referanse kilde kilder lenke lenker linker eksterne se også litteratur " +
    "historie historien historikk forlis forliset forlishistorien skipet vraket dag tilstand " +
    "klubben butikken oss tilbud luftfylling luftfyllinger fylling gassfylling gass kurs dykketurer turer aktivitet aktiviteter utleie klubbkveld trening verksted service produkter merker"
  ).split(" ")
);

const headingWords = (text: string) => text.toLocaleLowerCase("nb-NO").normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? [];

/** The heading names something besides the section and the page itself. */
export function saysMore(heading: string, title: string): boolean {
  const own = new Set(headingWords(title));
  return headingWords(heading).some((word) => !SECTION_WORDS.has(word) && !own.has(word));
}

/* Build ----------------------------------------------------------------------- */

export type BuiltPage = {
  detail: EntryDetail;
  /** Set for dive sites, wrecks, clubs and shops. */
  entry: EntrySummary | null;
  /** Set for articles, except the old front page. */
  article: ArticleSummary | null;
};

export function buildFromDoc(slug: string, doc: PageDoc, updatedAt: string | null): BuiltPage {
  const { fields, kind } = doc;
  const outline = SECTION_OUTLINES[bodyKind(doc)];

  // Number footnotes in reading order: the facts first, then the text.
  const notes: Inline[][] = [];
  const numberOf = new Map<string, number>();
  const renumber = (nodes: Inline[] | null): Inline[] | null => {
    if (!nodes) return nodes;
    return nodes.map((node): Inline => {
      if (node.t === "ref") {
        const content = doc.notes[node.n - 1] ?? [];
        const key = JSON.stringify(content);
        let n = numberOf.get(key);
        if (n === undefined) {
          notes.push(content);
          n = notes.length;
          numberOf.set(key, n);
        }
        return { t: "ref", n };
      }
      if ("c" in node) return { ...node, c: renumber(node.c)! };
      return node;
    });
  };
  const renumberBlock = (block: Block): Block => {
    switch (block.type) {
      case "paragraph":
        return { ...block, content: renumber(block.content)! };
      case "list":
        return { ...block, items: block.items.map((item) => ({ ...item, content: renumber(item.content)!, children: item.children.map((child) => renumberBlock(child) as typeof child) })) };
      case "image":
        return { ...block, image: { ...block.image, caption: renumber(block.image.caption ?? null) ?? undefined } };
      case "gallery":
        return {
          ...block,
          caption: renumber(block.caption ?? null) ?? undefined,
          images: block.images.map((image) => ({ ...image, caption: renumber(image.caption ?? null) ?? undefined })),
        };
      case "table":
        return { ...block, caption: renumber(block.caption ?? null) ?? undefined, rows: block.rows.map((row) => row.map((cell) => ({ ...cell, content: renumber(cell.content)! }))) };
      default:
        return block;
    }
  };

  const imageCaption = renumber(fields.imageCaption);
  const parking = renumber(fields.parking);
  const pageNotes = renumber(fields.notes);
  const facts = fields.facts.map((fact) => ({ ...fact, value: renumber(fact.value)! }));

  const blocks: Block[] = [];
  for (const def of outline) {
    const section = doc.sections.find((candidate) => candidate.key === def.key);
    if (!section || section.blocks.length === 0) continue;
    if (def.title) blocks.push({ type: "heading", level: 2, text: def.title, id: "" });
    blocks.push(...section.blocks.map(block => block.type === "heading" ? { ...block } : renumberBlock(block)));
  }
  if (notes.length > 0) blocks.push({ type: "references", items: notes });
  assignHeadingIds(blocks);

  const paragraphs = blocks.flatMap((block) => (block.type === "paragraph" ? [inlineText(block.content)] : []));
  const excerpt = makeExcerpt(paragraphs);
  const tags = withGasTags(fields.tags, fields.gas, kind);
  const isSite = kind === "dive_site" || kind === "wreck";

  const detail: EntryDetail = {
    slug,
    title: doc.title,
    kind,
    ...(kind !== "article" && bodyKind(doc) === "article" ? { freeBody: true } : {}),
    infoboxType: fields.infoboxType,
    image: fields.image,
    imageCaption: imageCaption && imageCaption.length > 0 ? imageCaption : null,
    level: isSite ? fields.level : null,
    depth: isSite ? fields.depth : null,
    access: isSite ? fields.access : null,
    parking: parking && parking.length > 0 ? parking : null,
    notes: pageNotes && pageNotes.length > 0 ? pageNotes : null,
    life: fields.life,
    wreck: kind === "wreck" ? fields.wreck : null,
    gas: kind === "club" || kind === "shop" ? fields.gas : null,
    contact: kind === "club" || kind === "shop" ? fields.contact : null,
    openingHours: fields.openingHours,
    facts,
    blocks,
    categories: fields.categories,
    tags,
    lat: fields.lat,
    lon: fields.lon,
    updatedAt,
    excerpt,
  };

  if (kind === "article") {
    const article: ArticleSummary | null =
      doc.title === "Forside"
        ? null
        : { slug, title: doc.title, excerpt, theme: articleTheme(doc.title, fields.categories, tags), categories: fields.categories, updatedAt, image: fields.image };
    return { detail, entry: null, article };
  }

  const level = detail.level;
  const depth = detail.depth;
  const access = detail.access;
  const entry: EntrySummary = {
    slug,
    title: doc.title,
    kind: kind as EntryKind,
    lat: detail.lat,
    lon: detail.lon,
    image: fields.image,
    excerpt,
    level: level ? { levels: level.levels, min: level.min } : null,
    depth: depth ? { min: depth.min, max: depth.max, open: depth.open } : null,
    access: access ? { shore: access.shore, boat: access.boat } : null,
    tags,
    categories: fields.categories,
    updatedAt,
    region: { county: null, municipality: null, source: null },
    travel: null,
  };
  return { detail, entry, article: null };
}

// Widgets own these fragment targets even when the article has a heading
// of the same name. The contents menu links to the unique author heading.
export const PAGE_ANCHORS = ["innhold", "bilder", "kommentarer", "kontakt", "fakta"];

function headingIds() {
  const used = new Set(PAGE_ANCHORS);
  return (text: string) => {
    const base = slugifyHeading(text);
    let id = base;
    for (let n = 2; used.has(id); n++) id = base + "-" + n;
    used.add(id);
    return id;
  };
}

function assignHeadingIds(blocks: Block[]) {
  const next = headingIds();
  for (const block of blocks) if (block.type === "heading") block.id = next(block.text);
}

export type SectionAnchors = { title?: string; headings: string[] };

/** Allocate the reader's anchors across the separate Tiptap fields. */
export function editorAnchors(doc: PageDoc) {
  const next = headingIds();
  const anchors: Record<string, SectionAnchors> = {};
  for (const def of SECTION_OUTLINES[bodyKind(doc)]) {
    const section = doc.sections.find(item => item.key === def.key);
    if (!section?.blocks.length) continue;
    const title = def.title ? next(def.title) : undefined;
    const headings = section.blocks.flatMap(block => block.type === "heading" ? [next(block.text)] : []);
    anchors[def.key] = { title, headings };
  }
  return anchors;
}

/** Gas tags follow the gas fields, so ticking Nitrox in the form is enough. */
function withGasTags(tags: Tag[], gas: GasInfo | null, kind: PageKind): Tag[] {
  if (kind !== "club" && kind !== "shop") return [...tags].sort();
  // "trimix_gas" can also come from the wiki's Trimix category, so it is only ever added here.
  const result = new Set<Tag>(tags.filter((tag) => tag !== "gas" && tag !== "nitrox"));
  if (result.has("closed")) result.delete("trimix_gas");
  else if (gas && (gas.air || gas.nitrox || gas.trimix || gas.argon || gas.continuous)) {
    result.add("gas");
    if (gas.nitrox) result.add("nitrox");
    if (gas.trimix) result.add("trimix_gas");
  }
  return [...result].sort();
}

export function makeExcerpt(paragraphs: string[], max = 200): string | null {
  const text = paragraphs.find((paragraph) => paragraph.length > 40) ?? paragraphs[0];
  if (!text) return null;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).replace(/[,;:\s]+$/, "")}…`;
}

export function normalizeKey(value: string) {
  return value.toLocaleLowerCase("nb-NO").replaceAll("_", " ").replace(/\s+/g, " ").trim();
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

/** Mainland Norway, Svalbard and Jan Mayen, with some margin. */
export function insideNorway(lat: number, lon: number) {
  return lat >= 57.5 && lat <= 81.5 && lon >= -9.5 && lon <= 35;
}
