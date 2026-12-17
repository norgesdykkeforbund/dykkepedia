/**
 * Typed document model produced from MediaWiki wikitext.
 *
 * The renderer turns these nodes into React elements, so no HTML strings from
 * the archive ever reach `dangerouslySetInnerHTML`.
 */

export type Inline =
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
  | { t: "math"; tex: string; text: string; tree: MathNode | null };

/** One MathML element, as produced by `lib/wikitext/math.ts`. */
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
};

export type ListItem = { content: Inline[]; children: ListBlock[] };
export type ListBlock = { type: "list"; ordered: boolean; items: ListItem[] };

export type TableCell = { header: boolean; content: Inline[]; colspan?: number; rowspan?: number };

export type Block =
  | { type: "heading"; level: 2 | 3 | 4; originalAnchor?: string; text: string; id: string }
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
  | { type: "references"; items: Inline[][] };

export type ParseOptions = {
  /** Title of the page being parsed, used for {{PAGENAME}}. */
  title?: string;
  /**
   * Resolve an internal link target (a page title, possibly with
   * underscores) to the slug of an existing page, or null when the page does
   * not exist. Missing targets are rendered as plain text.
   */
  resolvePage?: (title: string) => string | null;
  /** Resolve a file name to its archive path (e.g. "images/0/03/x.jpg"). */
  resolveMedia?: (file: string) => string | null;
  /**
   * Links into the other namespaces the site shows (`Bruker:`, `Diskusjon:`,
   * `Dykkepedia:`): target → slug, null when there is no such page, undefined
   * when the target is not in those namespaces. A link that finds nothing is
   * handled as without this option. Only the archive conversion sets it, so
   * main pages convert as they always have.
   */
  resolveNamespaced?: (target: string) => string | null | undefined;
};

export type ParsedDocument = {
  blocks: Block[];
  categories: string[];
  /** Every image file referenced by the body, in order of appearance. */
  imageFiles: string[];
};
