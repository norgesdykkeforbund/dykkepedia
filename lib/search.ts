/**
 * Full-text search over the pages' text (docs/full-text-search.md): the text
 * of a page document, the query's words, how near a typo is to a word of the
 * pages, and the snippet under each hit.
 *
 * Pure functions, so they run in tests. `lib/page-index.ts` matches and ranks
 * with SQLite's FTS5; `lib/content/search-index.ts` keeps the index of the
 * live pages; `/sok` shows the hits.
 */
import type { PageKind } from "@/lib/content/types";
import { type Block, type Inline, inlineText } from "@/lib/doc/model";
import { type PageDoc, bodyKind, SECTION_OUTLINES } from "@/lib/doc/page-doc";

/** A page's text, folded for matching (`fold`). */
export type PageText = {
  title: string;
  /** The headings written in the text, one per line. The fixed section titles («Dykket», «Historie») are left out: every page of a kind has them. */
  headings: string;
  /** Everything else readers see as text, as written (NFC), for the snippet. */
  body: string;
  /** `body` folded. It has the same length, so a position in one is the same position in the other. */
  folded: string;
};

export type IndexedPage = { slug: string; title: string; kind: PageKind; place: string | null; text: PageText };

/** A piece of a snippet; `mark` for a query word. */
export type Segment = { text: string; mark?: true };

export type SearchHit = { slug: string; title: string; kind: PageKind; place: string | null; snippet: Segment[] };

export type SearchResult = {
  /** The query's words as matched, folded; empty when it has none of two letters or more. */
  words: string[];
  /** Pages that have every word. */
  total: number;
  /** The best of them, at most `limit`. */
  hits: SearchHit[];
  /**
   * Set when the query as typed found nothing and its words that are on no
   * page were taken as the nearest words of the pages («kompresor» as
   * «kompressor»), which found pages: the query as corrected.
   */
  corrected?: { query: string };
};

/* Folding ---------------------------------------------------------------------- */

const ACCENTS = /[̀-ͯ]/g;
const folds = new Map<string, string>();

function foldChar(char: string): string {
  let folded = folds.get(char);
  if (folded === undefined) {
    folded = char.toLocaleLowerCase("nb-NO").normalize("NFD").replace(ACCENTS, "");
    // One character for one: a lone accent or «İ» (which lower-cases to two) stays as it is.
    if (folded.length !== char.length) folded = char;
    folds.set(char, folded);
  }
  return folded;
}

/**
 * Lower case without accents, as the title search compares
 * (`app/api/sok/route.ts`): «Ålesund» → «alesund», «Café» → «cafe»; «æ» and
 * «ø» stay. Unlike there, NFC text keeps its length, character for character,
 * so a match found in the folded text is at the same place in the text as
 * written.
 */
export function fold(text: string): string {
  return text.replace(/[A-Z\u0080-￿]/g, foldChar);
}

/* A page's text ------------------------------------------------------------------ */

/** Text pieces joined; after one that ends without punctuation comes a middle dot, so list items and facts don't run together. */
function joinParts(parts: string[]): string {
  const out: string[] = [];
  parts.forEach((part, index) => {
    if (index > 0) out.push(/[.,!?:;…]$/.test(parts[index - 1]) ? " " : " · ");
    out.push(part);
  });
  return out.join("");
}

/**
 * The text of a page as readers see it: the title, the headings in the
 * text, and the body (the sections, then the facts that are text, captions
 * and footnotes). Link addresses and file names are left out.
 */
export function pageText(doc: PageDoc): PageText {
  const headings: string[] = [];
  const parts: string[] = [];
  const add = (text: string | null | undefined) => {
    const clean = text?.replace(/\s+/g, " ").trim();
    if (clean) parts.push(clean);
  };
  const addInline = (nodes: Inline[] | null | undefined) => {
    if (nodes) add(inlineText(nodes));
  };
  const addBlock = (block: Block) => {
    switch (block.type) {
      case "heading":
        headings.push(block.text);
        break;
      case "paragraph":
        addInline(block.content);
        break;
      case "list":
        for (const item of block.items) {
          addInline(item.content);
          item.children.forEach(addBlock);
        }
        break;
      case "table":
        addInline(block.caption);
        for (const row of block.rows) for (const cell of row) addInline(cell.content);
        break;
      case "image":
        addInline(block.image.caption);
        break;
      case "gallery":
        addInline(block.caption);
        for (const image of block.images) addInline(image.caption);
        break;
      case "pre":
        add(block.text);
        break;
      case "references":
        block.items.forEach(addInline);
        break;
      default:
        break;
    }
  };

  // The sections a page of its kind shows, in their order (as `buildFromDoc` renders them).
  for (const def of SECTION_OUTLINES[bodyKind(doc)]) doc.sections.find((section) => section.key === def.key)?.blocks.forEach(addBlock);
  const { fields } = doc;
  addInline(fields.imageCaption);
  for (const fact of fields.facts) addInline(fact.value);
  addInline(fields.parking);
  addInline(fields.notes);
  if (doc.kind === "club" || doc.kind === "shop") {
    add(fields.gas?.notes);
    add(fields.contact?.visitAddress);
  }
  doc.notes.forEach(addInline);

  const body = joinParts(parts).normalize("NFC");
  return { title: fold(doc.title.normalize("NFC")), headings: fold(headings.join("\n").normalize("NFC")), body, folded: fold(body) };
}

/* The query ---------------------------------------------------------------------- */

const MAX_QUERY = 100;
const MAX_WORDS = 6;
export const MAX_HITS = 50;

/** The query's words, folded: letters and digits, two or more, the longest (likely rarest) first. */
export function queryWords(query: string): string[] {
  const words = fold(query.slice(0, MAX_QUERY).normalize("NFC"))
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2);
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, MAX_WORDS);
}

/** The query as typed, with each corrected word (`fold`ed, as in `queryWords`) replaced by its correction. */
export function correctedQuery(query: string, corrections: ReadonlyMap<string, string>): string {
  return query
    .slice(0, MAX_QUERY)
    .normalize("NFC")
    .replace(/[\p{L}\p{N}]+/gu, (word) => corrections.get(fold(word)) ?? word);
}

/* Correcting a word ------------------------------------------------------------------ */

/** Words shorter than this are not corrected: a typo in a short word is too near too many words. */
const MIN_CORRECTED = 4;

/** How many edits a query word that is on no page may be corrected by: 1 for words of 4 to 7 letters, 2 for longer ones, none for shorter ones or words with digits. */
export function maxEdits(word: string): number {
  if (word.length < MIN_CORRECTED || !/^\p{L}+$/u.test(word)) return 0;
  return word.length < 8 ? 1 : 2;
}

/** Rows of the distance table, reused from call to call. */
let rows = [new Int32Array(32), new Int32Array(32), new Int32Array(32)];

/**
 * The Damerau–Levenshtein distance of `a` and `b`: how many letters must be
 * inserted, deleted, replaced, or swapped with the next one, to turn one into
 * the other. It is the restricted form (optimal string alignment), where a
 * swapped pair is not edited again, as is usual for spelling.
 *
 * With `max`, it stops as soon as the distance is known to be more than that,
 * and returns `max + 1`: only the cells within `max` of the diagonal are
 * computed, and a row with none at `max` or less ends it.
 */
export function editDistance(a: string, b: string, max = Math.max(a.length, b.length)): number {
  if (a === b) return 0;
  const over = max + 1;
  if (Math.abs(a.length - b.length) > max) return over;
  if (rows[0].length <= b.length) rows = rows.map(() => new Int32Array(b.length + 1));
  let [twoBack, previous, current] = rows;
  for (let j = 0; j <= b.length; j++) previous[j] = Math.min(j, over);
  for (let i = 1; i <= a.length; i++) {
    const from = Math.max(1, i - max);
    const to = Math.min(b.length, i + max);
    current[from - 1] = from === 1 ? Math.min(i, over) : over;
    let rowMin = current[from - 1];
    const ca = a.charCodeAt(i - 1);
    for (let j = from; j <= to; j++) {
      const cb = b.charCodeAt(j - 1);
      let d = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (ca === cb ? 0 : 1));
      if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && cb === a.charCodeAt(i - 2) && twoBack[j - 2] + 1 < d) d = twoBack[j - 2] + 1;
      current[j] = d;
      if (d < rowMin) rowMin = d;
    }
    // The next row reads one cell past this row's band.
    if (to < b.length) current[to + 1] = over;
    if (rowMin > max) return over;
    const spare = twoBack;
    twoBack = previous;
    previous = current;
    current = spare;
  }
  return Math.min(previous[b.length], over);
}

/* Finding a word ------------------------------------------------------------------- */

const WORD_CHAR = /[\p{L}\p{N}]/u;
const isWordChar = (char: string | undefined) => char !== undefined && WORD_CHAR.test(char);

/**
 * Where a query word is in folded text, from `from` on, or -1: anywhere in a
 * word for words of 3 letters or more, as the index matches them; only as a
 * whole word for shorter ones («ål», not the «al» in «skal»).
 */
export function findWord(folded: string, word: string, from = 0): number {
  for (let at = folded.indexOf(word, from); at >= 0; at = folded.indexOf(word, at + 1)) {
    if (word.length >= 3 || (!isWordChar(folded[at - 1]) && !isWordChar(folded[at + word.length]))) return at;
  }
  return -1;
}

/* Snippet ------------------------------------------------------------------------- */

const BEFORE = 50;
const LENGTH = 180;

/**
 * A short piece of the text around `first` (the first match; the start of
 * the text when there is none), cut at spaces, with every query word in it
 * marked. Empty when the page has no text.
 */
export function snippet(text: Pick<PageText, "body" | "folded">, words: string[], first = -1): Segment[] {
  const { body, folded } = text;
  if (!body) return [];
  const at = Math.max(0, first);
  let from = 0;
  if (at > BEFORE) {
    const space = body.indexOf(" ", at - BEFORE);
    from = space >= 0 && space < at ? space + 1 : at - BEFORE;
  }
  let to = Math.min(body.length, from + LENGTH);
  if (to < body.length) {
    const space = body.lastIndexOf(" ", to);
    // A query word has no spaces, so a space after the match's start is after its end.
    if (space > at) to = space;
  }

  const window = folded.slice(from, to);
  const ranges: Array<[number, number]> = [];
  for (const word of words) for (let i = findWord(folded, word, from); i >= 0 && i + word.length <= to; i = findWord(folded, word, i + word.length)) ranges.push([i - from, i - from + word.length]);
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);

  const segments: Segment[] = [];
  const push = (start: number, end: number, mark: boolean) => {
    if (end <= start) return;
    const piece = body.slice(from + start, from + end);
    const last = segments[segments.length - 1];
    if (last && Boolean(last.mark) === mark) last.text += piece;
    else segments.push(mark ? { text: piece, mark: true } : { text: piece });
  };
  let pos = 0;
  for (const [start, end] of ranges) {
    if (end <= pos) continue;
    push(pos, start, false);
    push(Math.max(start, pos), end, true);
    pos = end;
  }
  push(pos, window.length, false);
  if (from > 0) segments.unshift({ text: "…" });
  if (to < body.length) segments.push({ text: "…" });
  return segments;
}
