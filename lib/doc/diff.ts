/**
 * Compare two versions of a page document.
 *
 * The result is one document that reads as the newer version with the
 * changes marked (`DiffMark` in lib/doc/model.ts): what only the newer
 * version has is marked "ins", what only the older one had stays in place
 * marked "del". It is built with `buildFromDoc` and shown through the page's
 * own views. Facts are compared field by field and also listed as
 * `FieldChange`s for the sidebar.
 *
 * Text is aligned per section: identical blocks first, then the remaining
 * ones paired by kind and likeness. Inside a pair of paragraphs, headings,
 * list items, captions or table cells the words are compared. Footnotes are
 * compared by their text, not their number.
 */
import { defaultLogoPosition, logoPositions } from "@/lib/ndf-logo";
import { CMAS_LEVELS } from "@/lib/cmas";
import type { Contact, GasInfo, ImageInfo, LevelInfo } from "@/lib/content/types";
import { accessNote, depthNote, formatAccess, formatDepth } from "@/lib/format";
import { HANDLED_FIELDS, KIND_LABEL, TAG_LABEL, fieldLabel } from "@/lib/labels";
import { type Block, type DiffMark, type ImageRef, type Inline, type ListBlock, type ListItem, type TableCell, inlineText } from "@/lib/doc/model";
import { type DocFields, type PageDoc, bodyKind, SECTION_OUTLINES } from "@/lib/doc/page-doc";

/** One fact that differs between the versions, as plain text for the sidebar. */
export type FieldChange = {
  /** `title`, `kind`, a `DocFields` key, `contact.<field>` or `fact:<infobox key>`. */
  key: string;
  label: string;
  before: string | null;
  after: string | null;
  /** For lists (Liv, Kjennetegn, Kategorier): what came and went. */
  added?: string[];
  removed?: string[];
};

export type DocDiff = {
  /** The newer version with the changes marked, for `buildFromDoc`. */
  doc: PageDoc;
  fields: FieldChange[];
  /** Whether the text (sections or footnotes) differs. */
  textChanged: boolean;
};

export function diffDocs(older: PageDoc, newer: PageDoc): DocDiff {
  // Footnotes: the newer version's, then those only the older one had. The older version's markers are renumbered to match.
  const keyOf = (note: Inline[]) => JSON.stringify(note);
  const olderKeys = new Set(older.notes.map(keyOf));
  const numbers = new Map<string, number>();
  newer.notes.forEach((note, index) => {
    if (!numbers.has(keyOf(note))) numbers.set(keyOf(note), index + 1);
  });
  const notes = newer.notes.map((note) => (olderKeys.has(keyOf(note)) ? note : markInline(note, "ins")));
  const renumber = older.notes.map((note) => {
    const known = numbers.get(keyOf(note));
    if (known !== undefined) return known;
    notes.push(markInline(note, "del"));
    numbers.set(keyOf(note), notes.length);
    return notes.length;
  });
  const old = remapRefs({ sections: older.sections, fields: older.fields }, renumber);

  const outline = SECTION_OUTLINES[bodyKind(newer)];
  const blocksOf = (sections: PageDoc["sections"], key: string) => sections.find((section) => section.key === key)?.blocks ?? [];
  const sections = outline.map((def) => ({ key: def.key, blocks: diffBlocks(blocksOf(old.sections, def.key), blocksOf(newer.sections, def.key)) }));
  // Text from sections the newer kind of page does not have stays visible, struck out, under "Annet".
  const leftover = old.sections.filter((section) => !outline.some((def) => def.key === section.key)).flatMap((section) => section.blocks);
  if (leftover.length > 0) (sections.find((section) => section.key === "annet") ?? sections[sections.length - 1]).blocks.push(...leftover.map((block) => markBlock(block, "del")));

  const { fields, changes } = diffFields(old.fields, newer.fields, newer.kind);
  if (older.title !== newer.title) changes.unshift({ key: "title", label: "Tittel", before: older.title, after: newer.title });
  if (older.kind !== newer.kind) changes.unshift({ key: "kind", label: "Type", before: KIND_LABEL[older.kind], after: KIND_LABEL[newer.kind] });

  const textChanged = /"diff(Text)?":/.test(JSON.stringify([sections, notes]));
  return { doc: { ...newer, fields, sections, notes }, fields: changes, textChanged };
}

/* Sequences ------------------------------------------------------------------- */

export type Step = { op: "eq"; a: number; b: number } | { op: "del"; a: number } | { op: "ins"; b: number };

/** Longer middles than this (old × new items) are shown as replaced, not compared. */
const MAX_CELLS = 4_000_000;

/**
 * The shortest way from one sequence to another (longest common subsequence).
 * Removals come before additions where both are possible.
 */
export function diffSequence(n: number, m: number, same: (a: number, b: number) => boolean): Step[] {
  let start = 0;
  while (start < n && start < m && same(start, start)) start += 1;
  let endA = n;
  let endB = m;
  while (endA > start && endB > start && same(endA - 1, endB - 1)) {
    endA -= 1;
    endB -= 1;
  }
  const steps: Step[] = [];
  for (let i = 0; i < start; i += 1) steps.push({ op: "eq", a: i, b: i });
  const rows = endA - start;
  const cols = endB - start;
  if (rows * cols > MAX_CELLS) {
    for (let i = start; i < endA; i += 1) steps.push({ op: "del", a: i });
    for (let j = start; j < endB; j += 1) steps.push({ op: "ins", b: j });
  } else {
    const width = cols + 1;
    const lengths = new Uint32Array((rows + 1) * width);
    const matches = new Uint8Array(rows * cols);
    for (let i = rows - 1; i >= 0; i -= 1) {
      for (let j = cols - 1; j >= 0; j -= 1) {
        if (same(start + i, start + j)) {
          matches[i * cols + j] = 1;
          lengths[i * width + j] = lengths[(i + 1) * width + j + 1] + 1;
        } else {
          lengths[i * width + j] = Math.max(lengths[(i + 1) * width + j], lengths[i * width + j + 1]);
        }
      }
    }
    let i = 0;
    let j = 0;
    while (i < rows || j < cols) {
      if (i < rows && j < cols && matches[i * cols + j] && lengths[i * width + j] === lengths[(i + 1) * width + j + 1] + 1) {
        steps.push({ op: "eq", a: start + i, b: start + j });
        i += 1;
        j += 1;
      } else if (j >= cols || (i < rows && lengths[(i + 1) * width + j] >= lengths[i * width + j + 1])) {
        steps.push({ op: "del", a: start + i });
        i += 1;
      } else {
        steps.push({ op: "ins", b: start + j });
        j += 1;
      }
    }
  }
  for (let i = endA; i < n; i += 1) steps.push({ op: "eq", a: i, b: i - endA + endB });
  return steps;
}

/** Words of a text, for telling how alike two pieces are. */
const wordsOf = (text: string) => text.toLocaleLowerCase("nb-NO").match(/[\p{L}\p{N}]+/gu) ?? [];

/** Shared words relative to all words, 0–1 (Sørensen–Dice). */
function likeness(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 1;
  const counts = new Map<string, number>();
  for (const word of a) counts.set(word, (counts.get(word) ?? 0) + 1);
  let shared = 0;
  for (const word of b) {
    const count = counts.get(word) ?? 0;
    if (count > 0) {
      shared += 1;
      counts.set(word, count - 1);
    }
  }
  return (2 * shared) / (a.length + b.length);
}

/** Changed items this alike are compared word by word; less alike ones show as removed and added. */
const PAIR_LIKENESS = 0.4;

/**
 * Align two lists: identical items first, then the rest paired where `alike`,
 * compared with `pair`; anything unpaired is marked with `mark`.
 */
function align<T>(older: T[], newer: T[], key: (item: T) => string, alike: (a: T, b: T) => boolean, pair: (a: T, b: T) => T[], mark: (item: T, as: DiffMark) => T): T[] {
  const oldKeys = older.map(key);
  const newKeys = newer.map(key);
  const out: T[] = [];
  let removed: T[] = [];
  let added: T[] = [];
  const flush = () => {
    if (removed.length === 0 && added.length === 0) return;
    const gone = removed;
    const come = added;
    for (const step of diffSequence(gone.length, come.length, (a, b) => alike(gone[a], come[b]))) {
      if (step.op === "eq") out.push(...pair(gone[step.a], come[step.b]));
      else if (step.op === "del") out.push(mark(gone[step.a], "del"));
      else out.push(mark(come[step.b], "ins"));
    }
    removed = [];
    added = [];
  };
  for (const step of diffSequence(older.length, newer.length, (a, b) => oldKeys[a] === newKeys[b])) {
    if (step.op === "eq") {
      flush();
      out.push(newer[step.b]);
    } else if (step.op === "del") removed.push(older[step.a]);
    else added.push(newer[step.b]);
  }
  flush();
  return out;
}

/* Inline text ----------------------------------------------------------------- */

type Wrap = { t: "strong" | "em" | "sup" | "sub" } | { t: "link"; kind: Extract<Inline, { t: "link" }>["kind"]; href: string };
type Token = { key: string; leaf: Inline; path: Wrap[]; word: boolean };

const wrapKey = (wrap: Wrap) => (wrap.t === "link" ? `link:${wrap.kind}:${wrap.href}` : wrap.t);
const PIECES = /\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu;

/** Words, spaces and punctuation, each with the formatting around it. Footnote markers, formulas, code and breaks are one token each. */
function tokenize(nodes: Inline[], path: Wrap[] = [], out: Token[] = []): Token[] {
  const prefix = `${path.map(wrapKey).join(">")}|`;
  for (const node of nodes) {
    switch (node.t) {
      case "text":
        for (const piece of node.v.match(PIECES) ?? []) {
          const space = /^\s/.test(piece);
          out.push({ key: prefix + (space ? " " : piece), leaf: { t: "text", v: piece }, path, word: !space && /[\p{L}\p{N}]/u.test(piece) });
        }
        break;
      case "strong":
      case "em":
      case "sup":
      case "sub":
        tokenize(node.c, [...path, { t: node.t }], out);
        break;
      case "link":
        tokenize(node.c, [...path, { t: "link", kind: node.kind, href: node.href }], out);
        break;
      default:
        out.push({ key: `${prefix}\u0000${JSON.stringify(node)}`, leaf: node, path, word: true });
    }
  }
  return out;
}

type Piece = { token: Token; mark?: DiffMark };

/** Inline nodes from marked tokens, formatting nested again. */
function assemble(pieces: Piece[], depth = 0): Inline[] {
  const out: Inline[] = [];
  let index = 0;
  while (index < pieces.length) {
    const { token, mark } = pieces[index];
    if (token.path.length === depth) {
      const last = out[out.length - 1];
      if (token.leaf.t === "text" && last?.t === "text" && last.diff === mark) last.v += token.leaf.v;
      else out.push(mark ? { ...token.leaf, diff: mark } : { ...token.leaf });
      index += 1;
      continue;
    }
    const wrap = token.path[depth];
    let end = index + 1;
    while (end < pieces.length && pieces[end].token.path.length > depth && wrapKey(pieces[end].token.path[depth]) === wrapKey(wrap)) end += 1;
    const children = assemble(pieces.slice(index, end), depth + 1);
    out.push(wrap.t === "link" ? { t: "link", kind: wrap.kind, href: wrap.href, c: children } : { t: wrap.t, c: children });
    index = end;
  }
  return out;
}

/** Every piece of text in `nodes` marked. */
export function markInline(nodes: Inline[], mark: DiffMark): Inline[] {
  return nodes.map((node) => ("c" in node ? { ...node, c: markInline(node.c, mark) } : { ...node, diff: mark }));
}

/**
 * Two runs of inline text compared word by word. A stretch of changes keeps
 * its removed words together before its added ones; a lone space, punctuation
 * or one short word between two changes joins them, so a rewritten sentence
 * reads as old sentence, new sentence.
 */
export function diffInline(older: Inline[], newer: Inline[]): Inline[] {
  const a = tokenize(older);
  const b = tokenize(newer);
  const steps = diffSequence(a.length, b.length, (i, j) => a[i].key === b[j].key);

  // Too little in common to read as an edit: show it replaced.
  const sharedWords = steps.filter((step) => step.op === "eq" && b[step.b].word).length;
  const words = Math.max(a.filter((token) => token.word).length, b.filter((token) => token.word).length);
  if (sharedWords === 0 || sharedWords < words * 0.25) {
    if (a.length === 0 && b.length === 0) return [];
    if (steps.every((step) => step.op === "eq")) return assemble(b.map((token) => ({ token })));
    return [...markInline(older, "del"), ...markInline(newer, "ins")];
  }

  type Run = { op: Step["op"]; steps: Step[] };
  const runs: Run[] = [];
  for (const step of steps) {
    const last = runs[runs.length - 1];
    const op = step.op === "eq" ? "eq" : "change";
    if (last && (last.op === "eq" ? "eq" : "change") === op) last.steps.push(step);
    else runs.push({ op: step.op, steps: [step] });
  }
  for (let index = 1; index < runs.length - 1; index += 1) {
    const run = runs[index];
    if (run.op !== "eq" || runs[index - 1].op === "eq" || runs[index + 1].op === "eq") continue;
    const runWords = run.steps.filter((step) => step.op === "eq" && b[step.b].word).map((step) => (step.op === "eq" ? b[step.b].leaf : null));
    const short = runWords.length === 0 || (runWords.length === 1 && runWords[0]?.t === "text" && runWords[0].v.length <= 3);
    if (short) run.op = "del";
  }

  const pieces: Piece[] = [];
  let removed: Piece[] = [];
  let added: Piece[] = [];
  const flush = () => {
    pieces.push(...removed, ...added);
    removed = [];
    added = [];
  };
  for (const run of runs) {
    if (run.op === "eq") {
      flush();
      for (const step of run.steps) if (step.op === "eq") pieces.push({ token: b[step.b] });
      continue;
    }
    for (const step of run.steps) {
      if (step.op === "eq") {
        removed.push({ token: a[step.a], mark: "del" });
        added.push({ token: b[step.b], mark: "ins" });
      } else if (step.op === "del") removed.push({ token: a[step.a], mark: "del" });
      else added.push({ token: b[step.b], mark: "ins" });
    }
  }
  flush();
  return assemble(pieces);
}

/** Inline text that may be missing on either side. */
function diffOptional(older: Inline[] | null | undefined, newer: Inline[] | null | undefined): Inline[] | null {
  const a = older && older.length > 0 ? older : null;
  const b = newer && newer.length > 0 ? newer : null;
  if (!a && !b) return null;
  if (!a) return markInline(b!, "ins");
  if (!b) return markInline(a, "del");
  return diffInline(a, b);
}

/* Blocks ------------------------------------------------------------------------ */

const blockKey = (block: Block) => JSON.stringify(block.type === "heading" ? { ...block, id: "" } : block);

function blockText(block: Block): string {
  switch (block.type) {
    case "paragraph":
      return inlineText(block.content);
    case "heading":
      return block.text;
    case "list":
      return listText(block);
    case "table":
      return block.rows.flatMap((row) => row.map((cell) => inlineText(cell.content))).join(" ");
    case "pre":
      return block.text;
    case "gallery":
      return block.images.map((image) => image.file).join(" ");
    default:
      return "";
  }
}
const listText = (list: ListBlock): string => list.items.map((item) => [inlineText(item.content), ...item.children.map(listText)].join(" ")).join(" ");

function alikeBlocks(a: Block, b: Block): boolean {
  if (a.type !== b.type) return false;
  switch (a.type) {
    case "image":
      return a.image.file === (b as typeof a).image.file;
    case "youtube":
    case "vimeo":
    case "sketchfab":
      return a.id === (b as typeof a).id;
    case "hr":
      return true;
    default:
      return likeness(wordsOf(blockText(a)), wordsOf(blockText(b))) >= PAIR_LIKENESS;
  }
}

function markImage(image: ImageRef, mark: DiffMark): ImageRef {
  return image.caption ? { ...image, caption: markInline(image.caption, mark) } : { ...image };
}

const markItem = (item: ListItem, mark: DiffMark): ListItem => ({ content: markInline(item.content, mark), children: item.children.map((child) => markList(child, mark)), diff: mark });
const markList = (list: ListBlock, mark: DiffMark): ListBlock => ({ ...list, items: list.items.map((item) => markItem(item, mark)) });
const markRow = (row: TableCell[], mark: DiffMark): TableCell[] => row.map((cell) => ({ ...cell, content: markInline(cell.content, mark), diff: mark }));

/** A whole block added or removed. */
export function markBlock(block: Block, mark: DiffMark): Block {
  switch (block.type) {
    case "paragraph":
      return { ...block, content: markInline(block.content, mark), diff: mark };
    case "heading":
      return { ...block, diffText: [{ t: "text", v: block.text, diff: mark }], diff: mark };
    case "list":
      return { ...markList(block, mark), diff: mark };
    case "image":
      return { ...block, image: markImage(block.image, mark), diff: mark };
    case "gallery":
      return { ...block, images: block.images.map((image) => ({ ...markImage(image, mark), diff: mark })), caption: block.caption && markInline(block.caption, mark), diff: mark };
    case "table":
      return { ...block, caption: block.caption && markInline(block.caption, mark), rows: block.rows.map((row) => markRow(row, mark)), diff: mark };
    default:
      return { ...block, diff: mark };
  }
}

function diffItems(older: ListItem[], newer: ListItem[]): ListItem[] {
  return align(
    older,
    newer,
    (item) => JSON.stringify(item),
    (a, b) => likeness(wordsOf(inlineText(a.content)), wordsOf(inlineText(b.content))) >= PAIR_LIKENESS,
    (a, b) => [{ ...b, content: diffInline(a.content, b.content), children: diffLists(a.children, b.children) }],
    markItem
  );
}

function diffLists(older: ListBlock[], newer: ListBlock[]): ListBlock[] {
  const out: ListBlock[] = [];
  for (let index = 0; index < Math.max(older.length, newer.length); index += 1) {
    const a = older[index];
    const b = newer[index];
    if (a && b) out.push({ ...b, items: diffItems(a.items, b.items) });
    else if (a) out.push(markList(a, "del"));
    else out.push(markList(b, "ins"));
  }
  return out;
}

function diffRows(older: TableCell[][], newer: TableCell[][]): TableCell[][] {
  return align(
    older,
    newer,
    (row) => JSON.stringify(row),
    (a, b) => a.length === b.length,
    (a, b) => [b.map((cell, index) => ({ ...cell, content: diffInline(a[index].content, cell.content) }))],
    markRow
  );
}

/** Two blocks of one kind, paired as old and new versions of each other. */
function diffBlock(a: Block, b: Block): Block[] {
  if (blockKey(a) === blockKey(b)) return [b];
  switch (b.type) {
    case "paragraph":
      return [{ ...b, content: diffInline((a as typeof b).content, b.content) }];
    case "heading":
      return [{ ...b, diffText: diffInline([{ t: "text", v: (a as typeof b).text }], [{ t: "text", v: b.text }]) }];
    case "list":
      return [{ ...b, items: diffItems((a as typeof b).items, b.items) }];
    case "image": {
      const caption = diffOptional((a as typeof b).image.caption, b.image.caption);
      return [{ ...b, image: { ...b.image, caption: caption ?? undefined } }];
    }
    case "gallery": {
      const old = a as typeof b;
      const images = align(
        old.images,
        b.images,
        (image) => JSON.stringify(image),
        (x, y) => x.file === y.file,
        (x, y) => [{ ...y, caption: diffOptional(x.caption, y.caption) ?? undefined }],
        (image, mark) => ({ ...markImage(image, mark), diff: mark })
      );
      return [{ ...b, images, caption: diffOptional(old.caption, b.caption) ?? undefined }];
    }
    case "table": {
      const old = a as typeof b;
      return [{ ...b, caption: diffOptional(old.caption, b.caption) ?? undefined, rows: diffRows(old.rows, b.rows) }];
    }
    default:
      return [markBlock(a, "del"), markBlock(b, "ins")];
  }
}

export function diffBlocks(older: Block[], newer: Block[]): Block[] {
  return align(older, newer, blockKey, alikeBlocks, diffBlock, markBlock);
}

/** Footnote markers renumbered (`map[n - 1]` is the new number of note n). */
function remapRefs<T>(value: T, map: number[]): T {
  return JSON.parse(JSON.stringify(value), (_key, item: unknown) => {
    if (typeof item === "object" && item !== null && (item as Inline).t === "ref") {
      const ref = item as Extract<Inline, { t: "ref" }>;
      return { ...ref, n: map[ref.n - 1] ?? ref.n };
    }
    return item;
  }) as T;
}

/* Facts -------------------------------------------------------------------------- */

const text = (nodes: Inline[] | null | undefined) => (nodes && nodes.length > 0 ? inlineText(nodes) || null : null);
/** A picture's file name from its stored path (stored decoded, as the media route expects). */
const fileName = (src: string | undefined) => (src ? (src.split("/").pop() ?? src).replaceAll("_", " ") : null);

/** A main picture by name: an archive picture's file, an upload by its number (two uploads by one photographer differ). */
const pictureName = (image: ImageInfo | null) => (!image ? null : "upload" in image ? `Opplastet bilde ${image.upload}` : fileName(image.src));

function levelText(level: LevelInfo | null): string | null {
  if (!level) return null;
  return level.levels.length > 0 ? level.levels.map((item) => CMAS_LEVELS[item].name).join(", ") : level.raw || null;
}

function gasText(gas: GasInfo | null): string | null {
  if (!gas) return null;
  const kinds = [gas.air && "Luft", gas.nitrox && "Nitrox", gas.trimix && "Trimix", gas.argon && "Argon", gas.continuous && "Kontinuerlig blanding"].filter(Boolean);
  return [kinds.join(", "), gas.notes].filter(Boolean).join(". ") || null;
}

/** Infobox rows a structured field above already compares (Dybde, Adkomst, Parkering, Liv): listed once. */
const MIRRORED_FACTS = new Set(["dykkedybde", "tilgjengelighet", "parkering", "liv"]);

const CONTACT: Array<[keyof Contact, string]> = [
  ["website", "www"],
  ["facebook", "facebook"],
  ["phone", "tlf"],
  ["email", "epost"],
  ["visitAddress", "besokadresse"],
  ["postAddress", "postadresse"],
  ["orgNumber", "orgnr"],
];

function diffFields(older: DocFields, newer: DocFields, kind: PageDoc["kind"]): { fields: DocFields; changes: FieldChange[] } {
  const changes: FieldChange[] = [];
  const compare = (key: string, label: string, before: string | null, after: string | null) => {
    if ((before ?? "") !== (after ?? "")) changes.push({ key, label, before, after });
  };
  const compareList = (key: string, label: string, before: string[], after: string[]) => {
    const added = after.filter((item) => !before.includes(item));
    const removed = before.filter((item) => !after.includes(item));
    if (added.length + removed.length > 0) changes.push({ key, label, before: before.join(", ") || null, after: after.join(", ") || null, added, removed });
  };
  const position = (fields: DocFields) => (fields.lat !== null && fields.lon !== null ? `${fields.lat.toFixed(5)}, ${fields.lon.toFixed(5)}` : null);

  compare("ndfLogo", "NDF-logo", logoPositions[older.ndfLogo ?? defaultLogoPosition], logoPositions[newer.ndfLogo ?? defaultLogoPosition]);
  compare("position", "Posisjon", position(older), position(newer));
  compare("image", "Bilde", pictureName(older.image), pictureName(newer.image));
  compare("imageCaption", "Bildetekst", text(older.imageCaption), text(newer.imageCaption));
  compare("level", "Nivå", levelText(older.level), levelText(newer.level));
  const depth = (f: DocFields) => [formatDepth(f.depth) ?? f.depth?.raw, depthNote(f.depth)].filter(Boolean).join(" · ") || null;
  const access = (f: DocFields) => [formatAccess(f.access) ?? f.access?.raw, accessNote(f.access)].filter(Boolean).join(" · ") || null;
  compare("depth", "Dybde", depth(older), depth(newer));
  compare("access", "Adkomst", access(older), access(newer));
  compare("parking", "Parkering", text(older.parking), text(newer.parking));
  compare("notes", "Merknader", text(older.notes), text(newer.notes));
  compareList("life", "Liv", older.life, newer.life);
  compare("gas", "Gassfylling", gasText(older.gas), gasText(newer.gas));
  for (const [field, labelKey] of CONTACT) compare(`contact.${field}`, fieldLabel(labelKey, kind), older.contact?.[field] ?? null, newer.contact?.[field] ?? null);
  const hours = (fields: DocFields) => fields.openingHours.map((row) => `${row.label}: ${row.value}`).join("; ") || null;
  compare("openingHours", "Åpningstider", hours(older), hours(newer));

  // Fact rows: compared by key, removed ones kept (struck out) after the rest.
  const oldFacts = new Map(older.facts.map((fact) => [fact.key, fact]));
  const newKeys = new Set(newer.facts.map((fact) => fact.key));
  const facts = newer.facts.map((fact) => {
    const before = oldFacts.get(fact.key);
    return { ...fact, value: before ? diffInline(before.value, fact.value) : markInline(fact.value, "ins") };
  });
  for (const fact of older.facts) if (!newKeys.has(fact.key)) facts.push({ ...fact, value: markInline(fact.value, "del") });
  for (const fact of [...newer.facts, ...older.facts.filter((item) => !newKeys.has(item.key))]) {
    if (HANDLED_FIELDS.has(fact.key) || MIRRORED_FACTS.has(fact.key)) continue;
    compare(`fact:${fact.key}`, fact.label, text(oldFacts.get(fact.key)?.value), text(newKeys.has(fact.key) ? fact.value : null));
  }

  compareList("tags", "Kjennetegn", older.tags.map((tag) => TAG_LABEL[tag]), newer.tags.map((tag) => TAG_LABEL[tag]));
  compareList("categories", "Kategorier", older.categories, newer.categories);

  return {
    changes,
    fields: {
      ...newer,
      imageCaption: diffOptional(older.imageCaption, newer.imageCaption),
      parking: diffOptional(older.parking, newer.parking),
      notes: diffOptional(older.notes, newer.notes),
      facts,
      // Species no longer listed stay, so the sidebar can strike them out.
      life: [...newer.life, ...older.life.filter((name) => !newer.life.includes(name))],
    },
  };
}
