/**
 * The site's document model: what page text is stored and rendered as.
 *
 * The renderer turns these nodes into React elements, so no HTML strings ever
 * reach `dangerouslySetInnerHTML`. The editor (Tiptap) converts to and from
 * this model in `lib/doc/tiptap.ts`.
 */

/**
 * A mark in the comparison of two versions (`lib/doc/diff.ts`): "ins" for
 * what only the newer version has, "del" for what only the older one had.
 * Only comparisons carry marks; they are never stored, since
 * `lib/doc/validate.ts` rebuilds every saved document from known fields.
 */
export type DiffMark = "ins" | "del";
type Marked = { diff?: DiffMark };

export type Inline = (
  | { t: "text"; v: string }
  | { t: "strong"; c: Inline[] }
  | { t: "em"; c: Inline[] }
  | { t: "sup"; c: Inline[] }
  | { t: "sub"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "br" }
  /** Footnote marker; `n` is the 1-based footnote number. */
  | { t: "ref"; n: number }
  | { t: "link"; kind: LinkKind; href: string; c: Inline[] }
  /**
   * A formula from a <math> tag. `tree` is whitelisted MathML for the browser
   * to typeset (null if it could not be built); `text` is a plain-text version.
   */
  | { t: "math"; tex: string; text: string; tree: MathNode | null }
) &
  Marked;

/** The longest formula (its LaTeX) the editor and the save check take. Here, not in lib/doc/math.ts, so the editor can use it without loading KaTeX. */
export const MAX_TEX_LENGTH = 2000;

/** One MathML element, as the old wiki's formulas were converted at import. */
export type MathNode = { tag: string; attrs?: Record<string, string>; children: Array<MathNode | string> };

/**
 * `page` links point at another archived page (href is its slug), `category`
 * links point at an overview filter (href is the category name), `external`
 * links are absolute http(s)/mailto URLs and `media` links are archive file
 * paths served from `/media`.
 */
export type LinkKind = "page" | "category" | "external" | "media";

export type ImageRef = {
  /** Normalised file name, e.g. "Gravdalsneset1.jpg". */
  file: string;
  caption?: Inline[];
  alt?: string;
  /** Filled in by the content build when the file exists in the archive. */
  src?: string;
  width?: number;
  height?: number;
  /**
   * A picture uploaded in the editor (`page_pictures`, lib/page-pictures.ts),
   * served from /bilder/side/<id>/…; it has no `src`. Its size and «Foto»
   * name are filled in from the stored picture when the page is saved.
   */
  upload?: number;
  /** The «Foto» name of an uploaded picture. */
  credit?: string;
  /** In a comparison: the picture was added to or removed from a gallery. */
  diff?: DiffMark;
};

export type ListItem = { content: Inline[]; children: ListBlock[]; diff?: DiffMark };
export type ListBlock = { type: "list"; ordered: boolean; items: ListItem[] };

export type TableCell = { header: boolean; content: Inline[]; colspan?: number; rowspan?: number; diff?: DiffMark };

/** In a comparison, a block marked as a whole was added or removed. */
export type Block = (
  /** `diffText`, only in a comparison: the text with the changes marked. */
  | { type: "heading"; level: 2 | 3 | 4; originalAnchor?: string; text: string; id: string; diffText?: Inline[] }
  | { type: "paragraph"; content: Inline[]; indent?: number }
  | ListBlock
  | { type: "image"; image: ImageRef; float: "left" | "right" | "none"; framed: boolean }
  | { type: "gallery"; images: ImageRef[]; caption?: Inline[] }
  | { type: "table"; caption?: Inline[]; rows: TableCell[][] }
  | { type: "youtube"; id: string }
  | { type: "vimeo"; id: string }
  | { type: "sketchfab"; id: string }
  | { type: "pre"; text: string }
  | { type: "hr" }
  | { type: "references"; items: Inline[][] }
) &
  Marked;

/**
 * MathML that KaTeX may produce and the renderer may output. Anything else
 * makes the formula fall back to plain text, so the stored tree can never
 * carry arbitrary markup.
 */
export const MATHML_TAGS = new Set([
  "math", "semantics", "annotation", "mrow", "mi", "mn", "mo", "ms", "mtext", "mspace", "mfrac", "msqrt", "mroot",
  "msub", "msup", "msubsup", "munder", "mover", "munderover", "mtable", "mtr", "mtd", "mstyle", "mpadded", "mphantom", "menclose",
]);

export const MATHML_ATTRS = new Set([
  "mathvariant", "accent", "accentunder", "stretchy", "fence", "separator", "lspace", "rspace", "minsize", "maxsize", "movablelimits",
  "linethickness", "displaystyle", "scriptlevel", "encoding", "columnalign", "rowspacing", "columnspacing", "width", "height", "depth",
  "notation", "form", "largeop", "symmetric",
]);

/** Plain text of inline nodes, whitespace collapsed. Footnote markers are left out. */
export function inlineText(nodes: Inline[]): string {
  return rawText(nodes).replace(/\s+/g, " ").trim();
}

/** Spaces at the edges of bold or linked text are kept: "på <b>hjemmesiden</b>" needs the one before it. */
function rawText(nodes: Inline[]): string {
  return nodes
    .map((node) => {
      if (node.t === "text" || node.t === "code") return node.v;
      if (node.t === "math") return node.text;
      if (node.t === "br") return " ";
      if (node.t === "ref") return "";
      return rawText(node.c);
    })
    .join("");
}

/** Anchor id for a heading, as the imported pages had them. */
export function slugifyHeading(text: string): string {
  return (
    text
      .toLocaleLowerCase("nb-NO")
      .normalize("NFC")
      .replace(/[^a-z0-9æøåäöüé]+/g, "-")
      .replace(/^-+|-+$/g, "") || "seksjon"
  );
}
