/**
 * The editor's schema and the conversion between the stored model
 * (`Block`/`Inline`) and Tiptap's JSON.
 *
 * Shared by the browser editor and the tests, so the round-trip test checks
 * the very schema people edit with. Nothing here imports React; the editor
 * adds its node views on top (`components/edit/`).
 *
 * Every attribute is also written to and read from HTML (`data-*`), because
 * copy, cut, paste and dragging between the section editors go through
 * HTML. Pasted values are untrusted like everything else: the save check
 * (`lib/doc/validate.ts`) rebuilds them.
 */
import { type Extensions, type JSONContent, Node } from "@tiptap/core";
import Code from "@tiptap/extension-code";
import Document from "@tiptap/extension-document";
import Link from "@tiptap/extension-link";
import Paragraph from "@tiptap/extension-paragraph";
import { ListItem } from "@tiptap/extension-list";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import StarterKit from "@tiptap/starter-kit";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import type { PageKind } from "@/lib/content/types";
import type { Block, Inline, LinkKind, ListBlock, TableCell as StoredCell } from "@/lib/doc/model";

/* Schema ---------------------------------------------------------------------- */

/** Blocks that are more than text, each held whole in one node: images, galleries, videos, preformatted text, and a table with a caption (one without is edited cell by cell, `tableToTiptap`). Pictures and galleries are changed in their cards (components/edit/picture-cards.tsx). */
export type LockedBlock = Extract<Block, { type: "image" | "gallery" | "table" | "youtube" | "vimeo" | "sketchfab" | "pre" }>;
export const LOCKED_TYPES = new Set<Block["type"]>(["image", "gallery", "table", "youtube", "vimeo", "sketchfab", "pre"]);

/** A paragraph that remembers the wiki's indent (":" lines). */
const IndentParagraph = Paragraph.extend({
  addAttributes() {
    return {
      indent: {
        default: null,
        parseHTML: (element) => Number(element.getAttribute("data-indent")) || null,
        renderHTML: (attributes) => (attributes.indent ? { "data-indent": attributes.indent } : {}),
      },
    };
  },
});

/** List items hold one paragraph and nested lists, as the stored model does. */
const SimpleListItem = ListItem.extend({ content: "paragraph (bulletList | orderedList)*" });

/**
 * Tables in the text, edited cell by cell (docs/full-editing.md). A cell holds
 * text: paragraphs, joined with line breaks when stored, as the stored model
 * keeps one line of inline content per cell. A table with a caption (none of
 * the pages has one) stays a locked block.
 */
const TextTable = Table.configure({ resizable: false, allowTableNodeSelection: false });
const TextCell = TableCell.extend({ content: "paragraph+" });
const TextHeader = TableHeader.extend({ content: "paragraph+" });

/** Code may sit inside bold or a link, as it can in the stored model. */
const InlineCode = Code.extend({ excludes: "" });

const json = (element: HTMLElement, name: string, fallback: unknown) => {
  try {
    return JSON.parse(element.getAttribute(name) ?? "") as unknown;
  } catch {
    return fallback;
  }
};

const LINK_KINDS: LinkKind[] = ["page", "category", "external", "media"];

/** A link pasted from a page of this site (`/wiki/Name`) is a page link. */
function pastedLink(element: HTMLElement): { kind: LinkKind; href: string } {
  const kind = element.getAttribute("data-kind") as LinkKind | null;
  const stored = element.getAttribute("data-href");
  if (kind && LINK_KINDS.includes(kind) && stored !== null) return { kind, href: stored };
  const href = element.getAttribute("href") ?? "";
  const page = /^(?:https?:\/\/[^/]+)?\/wiki\/([^/?#]+)$/.exec(href);
  if (page) {
    try {
      return { kind: "page", href: decodeURIComponent(page[1]).replaceAll("_", " ") };
    } catch {
      return { kind: "external", href };
    }
  }
  return { kind: "external", href };
}

/** Links know whether they point at a page, a category, a file or the web. */
export const SiteLink = Link.extend({
  inclusive: false,
  addAttributes() {
    return {
      kind: {
        default: "external" as LinkKind,
        parseHTML: (element) => pastedLink(element).kind,
        renderHTML: (attributes) => ({ "data-kind": attributes.kind }),
      },
      href: {
        default: null,
        parseHTML: (element) => pastedLink(element).href,
        renderHTML: (attributes) => ({ href: linkHref(attributes.kind as LinkKind, attributes.href as string), "data-href": attributes.href }),
      },
    };
  },
}).configure({ openOnClick: false, autolink: true, linkOnPaste: true, protocols: ["mailto", "tel"] });

export function linkHref(kind: LinkKind, href: string) {
  if (kind === "page") return `/wiki/${encodeURIComponent(href)}`;
  if (kind === "category") return `/oversikt?kategori=${encodeURIComponent(href)}`;
  if (kind === "media") return `/media/${href}`;
  return href;
}

/** A footnote: an inline marker whose text is kept on the node. */
export const Footnote = Node.create({
  name: "footnote",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      content: {
        default: [] as Inline[],
        parseHTML: (element) => json(element, "data-footnote", []),
        renderHTML: (attributes) => ({ "data-footnote": JSON.stringify(attributes.content ?? []) }),
      },
    };
  },
  parseHTML() {
    // Before the superscript mark, which would otherwise claim the <sup>.
    return [{ tag: "sup[data-footnote]", priority: 100 }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["sup", HTMLAttributes, "*"];
  },
});

/** A formula, held whole: its LaTeX, text and MathML (the save check builds the MathML again from the LaTeX). */
export const MathInline = Node.create({
  name: "math",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return {
      node: {
        default: null,
        parseHTML: (element) => json(element, "data-math", null),
        renderHTML: (attributes) => ({ "data-math": JSON.stringify(attributes.node) }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-math]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, "ƒ"];
  },
});

/** One locked block (see `LockedBlock`). */
export const Locked = Node.create({
  name: "locked",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      block: {
        default: null,
        parseHTML: (element) => json(element, "data-locked", null),
        renderHTML: (attributes) => ({ "data-locked": JSON.stringify(attributes.block) }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-locked]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", HTMLAttributes];
  },
});

const OFF = {
  blockquote: false,
  bold: false,
  bulletList: false,
  code: false,
  codeBlock: false,
  document: false,
  dropcursor: false,
  hardBreak: false,
  heading: false,
  horizontalRule: false,
  italic: false,
  link: false,
  listItem: false,
  listKeymap: false,
  orderedList: false,
  paragraph: false,
  strike: false,
  trailingNode: false,
  underline: false,
  undoRedo: false,
} as const;

/** The editor for a section's text. Only fixed outlines reserve level two for section titles. */
export function bodyExtensions(kind: PageKind): Extensions {
  return [
    Document.extend({ content: "block+" }),
    IndentParagraph,
    StarterKit.configure({
      ...OFF,
      bold: {},
      italic: {},
      hardBreak: {},
      heading: { levels: kind === "article" ? [2, 3, 4] : [3, 4] },
      horizontalRule: {},
      bulletList: {},
      orderedList: {},
      listKeymap: {},
      undoRedo: {},
      dropcursor: {},
    }),
    SimpleListItem,
    InlineCode,
    Subscript,
    Superscript,
    SiteLink,
    Footnote,
    MathInline,
    Locked,
    TextTable,
    TableRow,
    TextHeader,
    TextCell,
  ];
}

/** The editor for one line of formatted text in the facts form (parking, notes, captions, facts). */
export function inlineExtensions(): Extensions {
  return [
    Document.extend({ content: "paragraph" }),
    Paragraph,
    StarterKit.configure({ ...OFF, bold: {}, italic: {}, hardBreak: {}, undoRedo: {} }),
    InlineCode,
    Subscript,
    Superscript,
    SiteLink,
    Footnote,
    MathInline,
  ];
}

/* Stored model → Tiptap --------------------------------------------------------- */

type MarkJSON = { type: string; attrs?: Record<string, unknown> };

export function inlineToTiptap(nodes: Inline[] | null | undefined, notes: Inline[][], marks: MarkJSON[] = []): JSONContent[] {
  const out: JSONContent[] = [];
  for (const node of nodes ?? []) {
    switch (node.t) {
      case "text":
        // A line break inside text shows as a space on the page; in the editor it would turn into a real break when pasted.
        if (node.v) out.push({ type: "text", text: node.v.replace(/\r\n?|\n/g, " "), ...(marks.length ? { marks } : {}) });
        break;
      case "code":
        if (node.v) out.push({ type: "text", text: node.v, marks: [...marks, { type: "code" }] });
        break;
      case "strong":
        out.push(...inlineToTiptap(node.c, notes, [...marks, { type: "bold" }]));
        break;
      case "em":
        out.push(...inlineToTiptap(node.c, notes, [...marks, { type: "italic" }]));
        break;
      case "sup":
        out.push(...inlineToTiptap(node.c, notes, [...marks, { type: "superscript" }]));
        break;
      case "sub":
        out.push(...inlineToTiptap(node.c, notes, [...marks, { type: "subscript" }]));
        break;
      case "link":
        out.push(...inlineToTiptap(node.c, notes, [...marks.filter((mark) => mark.type !== "link"), { type: "link", attrs: { kind: node.kind, href: node.href } }]));
        break;
      case "br":
        out.push({ type: "hardBreak", ...(marks.length ? { marks } : {}) });
        break;
      case "ref":
        out.push({ type: "footnote", attrs: { content: notes[node.n - 1] ?? [] } });
        break;
      case "math":
        out.push({ type: "math", attrs: { node } });
        break;
    }
  }
  return out;
}

function listToTiptap(list: ListBlock, notes: Inline[][]): JSONContent {
  return {
    type: list.ordered ? "orderedList" : "bulletList",
    content: list.items.map((item) => ({
      type: "listItem",
      content: [paragraph(item.content, notes), ...item.children.map((child) => listToTiptap(child, notes))],
    })),
  };
}

function paragraph(content: Inline[], notes: Inline[][], indent?: number): JSONContent {
  const inner = inlineToTiptap(content, notes);
  return { type: "paragraph", ...(indent ? { attrs: { indent } } : {}), ...(inner.length ? { content: inner } : {}) };
}

function tableToTiptap(rows: StoredCell[][], notes: Inline[][]): JSONContent {
  return {
    type: "table",
    content: rows.map((row) => ({
      type: "tableRow",
      content: row.map((cell) => ({
        type: cell.header ? "tableHeader" : "tableCell",
        attrs: { colspan: cell.colspan ?? 1, rowspan: cell.rowspan ?? 1, colwidth: null },
        content: [paragraph(cell.content, notes)],
      })),
    })),
  };
}

/** A section's blocks as a Tiptap document. Footnote numbers are resolved against `notes`. */
export function blocksToTiptap(blocks: Block[], notes: Inline[][]): JSONContent {
  const content: JSONContent[] = [];
  for (const block of blocks) {
    if (block.type === "paragraph") content.push(paragraph(block.content, notes, block.indent));
    else if (block.type === "heading") content.push({ type: "heading", attrs: { level: block.level }, content: block.text ? [{ type: "text", text: block.text }] : [] });
    else if (block.type === "list") content.push(listToTiptap(block, notes));
    else if (block.type === "hr") content.push({ type: "horizontalRule" });
    else if (block.type === "table" && !block.caption) content.push(tableToTiptap(block.rows, notes));
    else if (LOCKED_TYPES.has(block.type)) content.push({ type: "locked", attrs: { block: resolveRefs(block as LockedBlock, notes) } });
  }
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/** One line of inline text as a Tiptap document. */
export function inlineDoc(nodes: Inline[] | null, notes: Inline[][]): JSONContent {
  const inner = inlineToTiptap(nodes, notes);
  return { type: "doc", content: [{ type: "paragraph", ...(inner.length ? { content: inner } : {}) }] };
}

/* Tiptap → stored model --------------------------------------------------------- */

/** Collects footnotes in the order they are met, numbering identical ones once. */
export class NoteCollector {
  readonly notes: Inline[][] = [];
  private readonly numbers = new Map<string, number>();
  add(content: Inline[]): number {
    const key = JSON.stringify(content);
    let n = this.numbers.get(key);
    if (n === undefined) {
      this.notes.push(content);
      n = this.notes.length;
      this.numbers.set(key, n);
    }
    return n;
  }
}

const MARK_ORDER = ["link", "bold", "italic", "superscript", "subscript"];
type Run = { marks: MarkJSON[]; leaf: Inline };

function sameMark(a: MarkJSON, b: MarkJSON) {
  return a.type === b.type && JSON.stringify(a.attrs ?? {}) === JSON.stringify(b.attrs ?? {});
}

function wrap(mark: MarkJSON, children: Inline[]): Inline {
  switch (mark.type) {
    case "link":
      return { t: "link", kind: (mark.attrs?.kind as LinkKind) ?? "external", href: String(mark.attrs?.href ?? ""), c: children };
    case "bold":
      return { t: "strong", c: children };
    case "italic":
      return { t: "em", c: children };
    case "superscript":
      return { t: "sup", c: children };
    default:
      return { t: "sub", c: children };
  }
}

function buildTree(runs: Run[]): Inline[] {
  const out: Inline[] = [];
  let index = 0;
  while (index < runs.length) {
    const run = runs[index];
    if (run.marks.length === 0) {
      const last = out[out.length - 1];
      if (run.leaf.t === "text" && last?.t === "text") last.v += run.leaf.v;
      else out.push(run.leaf.t === "text" ? { ...run.leaf } : run.leaf);
      index += 1;
      continue;
    }
    const outer = run.marks[0];
    let end = index;
    while (end < runs.length && runs[end].marks.length > 0 && sameMark(runs[end].marks[0], outer)) end += 1;
    out.push(wrap(outer, buildTree(runs.slice(index, end).map((item) => ({ marks: item.marks.slice(1), leaf: item.leaf })))));
    index = end;
  }
  return out;
}

export function tiptapToInline(content: JSONContent[] | undefined, notes: NoteCollector): Inline[] {
  const runs: Run[] = [];
  for (const node of content ?? []) {
    const nodeMarks = ((node.marks ?? []) as MarkJSON[]).filter((mark) => MARK_ORDER.includes(mark.type));
    nodeMarks.sort((a, b) => MARK_ORDER.indexOf(a.type) - MARK_ORDER.indexOf(b.type));
    const isCode = (node.marks ?? []).some((mark) => mark.type === "code");
    let leaf: Inline | null = null;
    if (node.type === "text" && node.text) leaf = isCode ? { t: "code", v: node.text } : { t: "text", v: node.text };
    else if (node.type === "hardBreak") leaf = { t: "br" };
    else if (node.type === "footnote") leaf = { t: "ref", n: notes.add((node.attrs?.content as Inline[]) ?? []) };
    else if (node.type === "math" && node.attrs?.node) leaf = node.attrs.node as Inline;
    if (leaf) runs.push({ marks: nodeMarks, leaf });
  }
  return buildTree(runs);
}

function tiptapToList(node: JSONContent, notes: NoteCollector): ListBlock {
  return {
    type: "list",
    ordered: node.type === "orderedList",
    items: (node.content ?? []).map((item) => {
      const parts = item.content ?? [];
      const paragraphs = parts.filter((part) => part.type === "paragraph");
      const content = paragraphs.flatMap((part, index): Inline[] => [...(index > 0 ? [{ t: "br" } as Inline] : []), ...tiptapToInline(part.content, notes)]);
      return { content, children: parts.filter((part) => part.type === "bulletList" || part.type === "orderedList").map((part) => tiptapToList(part, notes)) };
    }),
  };
}

/** A table's rows and cells; null when it has no cells left. */
function tiptapToTable(node: JSONContent, notes: NoteCollector): Block | null {
  const rows = (node.content ?? [])
    .map((row) =>
      (row.content ?? []).map((cell): StoredCell => {
        const paragraphs = (cell.content ?? []).filter((part) => part.type === "paragraph");
        const content = paragraphs.flatMap((part, index): Inline[] => [...(index > 0 ? [{ t: "br" } as Inline] : []), ...tiptapToInline(part.content, notes)]);
        const colspan = Number(cell.attrs?.colspan) || 1;
        const rowspan = Number(cell.attrs?.rowspan) || 1;
        return { header: cell.type === "tableHeader", content, ...(colspan > 1 ? { colspan } : {}), ...(rowspan > 1 ? { rowspan } : {}) };
      })
    )
    .filter((row) => row.length > 0);
  return rows.length > 0 ? { type: "table", rows } : null;
}

/** A section's Tiptap document as stored blocks. Empty paragraphs and headings are dropped. */
export function tiptapToBlocks(doc: JSONContent, notes: NoteCollector): Block[] {
  const blocks: Block[] = [];
  for (const node of doc.content ?? []) {
    if (node.type === "paragraph") {
      const content = tiptapToInline(node.content, notes);
      if (content.length === 0) continue;
      const indent = Number(node.attrs?.indent) || 0;
      blocks.push(indent ? { type: "paragraph", content, indent } : { type: "paragraph", content });
    } else if (node.type === "heading") {
      const text = (node.content ?? []).map((part) => part.text ?? "").join("").replace(/\s+/g, " ").trim();
      if (text) blocks.push({ type: "heading", level: Number(node.attrs?.level) as 2 | 3 | 4, text, id: "" });
    } else if (node.type === "bulletList" || node.type === "orderedList") {
      blocks.push(tiptapToList(node, notes));
    } else if (node.type === "horizontalRule") {
      blocks.push({ type: "hr" });
    } else if (node.type === "table") {
      const table = tiptapToTable(node, notes);
      if (table) blocks.push(table);
    } else if (node.type === "locked" && node.attrs?.block) {
      blocks.push(numberRefs(node.attrs.block as LockedBlock, notes));
    }
  }
  return blocks;
}

/** One line of inline text from a Tiptap document; null when empty. */
export function inlineFromDoc(doc: JSONContent, notes: NoteCollector): Inline[] | null {
  const inline = tiptapToInline(doc.content?.[0]?.content, notes);
  return inline.length > 0 ? inline : null;
}

/* Footnotes inside locked blocks ---------------------------------------------------
 * A caption in a gallery can carry a footnote. While editing, the block holds
 * the footnote's text (`{ t: "ref", n: 0, note }`); on save it gets its number. */

type HeldRef = { t: "ref"; n: number; note?: Inline[] };

function mapInline(nodes: Inline[] | undefined, fn: (ref: HeldRef) => Inline): Inline[] | undefined {
  return nodes?.map((node) => (node.t === "ref" ? fn(node as HeldRef) : "c" in node ? { ...node, c: mapInline(node.c, fn)! } : node));
}

function mapLockedInline(block: LockedBlock, fn: (ref: HeldRef) => Inline): LockedBlock {
  if (block.type === "image") return { ...block, image: { ...block.image, caption: mapInline(block.image.caption, fn) } };
  if (block.type === "gallery") return { ...block, caption: mapInline(block.caption, fn), images: block.images.map((image) => ({ ...image, caption: mapInline(image.caption, fn) })) };
  if (block.type === "table") return { ...block, caption: mapInline(block.caption, fn), rows: block.rows.map((row) => row.map((cell) => ({ ...cell, content: mapInline(cell.content, fn)! }))) };
  return block;
}

function resolveRefs(block: LockedBlock, notes: Inline[][]): LockedBlock {
  return mapLockedInline(block, (ref) => ({ t: "ref", n: 0, note: notes[ref.n - 1] ?? [] }) as Inline);
}

function numberRefs(block: LockedBlock, notes: NoteCollector): LockedBlock {
  return mapLockedInline(block, (ref) => ({ t: "ref", n: notes.add(ref.note ?? []) }));
}

/**
 * A caption inside a locked block (its footnotes held as text) as a one-line
 * Tiptap document, for the caption's own editor in the block's card
 * (components/edit/picture-cards.tsx).
 */
export function captionToTiptap(caption: Inline[] | undefined): JSONContent {
  const notes: Inline[][] = [];
  const numbered = mapInline(caption, (ref) => {
    notes.push(ref.note ?? []);
    return { t: "ref", n: notes.length };
  });
  return inlineDoc(numbered ?? null, notes);
}

/** The caption back from its editor, footnotes held as text again; undefined when empty. */
export function captionFromTiptap(doc: JSONContent): Inline[] | undefined {
  const collector = new NoteCollector();
  const inline = inlineFromDoc(doc, collector);
  return inline ? mapInline(inline, (ref) => ({ t: "ref", n: 0, note: collector.notes[ref.n - 1] ?? [] }) as Inline) : undefined;
}

/** A locked block with footnotes written out, for comparing blocks regardless of numbering. */
export function lockedKey(block: LockedBlock, notes: Inline[][]): string {
  return JSON.stringify(resolveRefs(block, notes));
}
