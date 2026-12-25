/**
 * A page as clean Markdown: the version advertised with
 * <link rel="alternate" type="text/markdown" href="/wiki/<slug>.md"> and
 * served by app/api/v1/pages/[slug]/markdown (the /wiki/<slug>.md address is
 * rewritten there in proxy.ts).
 *
 * The facts come from the document's own fields and the body from its
 * sections in outline order, the same order the page renders
 * (lib/doc/page-doc.ts, lib/search.ts pageText). Footnote markers become
 * GFM footnotes; links become absolute addresses so the document stands
 * alone. Wiki text is untrusted data; the footer says so.
 */
import { CMAS_LEVELS } from "@/lib/cmas";
import type { LevelInfo } from "@/lib/content/types";
import { formatAccess, formatDepth } from "@/lib/format";
import { SITE_LICENCE } from "@/lib/licence";
import { imageSource, mediaUrl } from "@/lib/media-url";
import { wikiHref } from "@/lib/wiki-namespaces";
import type { Block, ImageRef, Inline, ListBlock } from "@/lib/doc/model";
import { inlineText } from "@/lib/doc/model";
import { SECTION_OUTLINES, bodyKind, type PageDoc } from "@/lib/doc/page-doc";

export type MarkdownContext = {
  /** Absolute origin links are built against, e.g. https://dykkepedia.com. */
  origin: string;
  /** The page's slug, for the source link in the footer. */
  slug: string;
  /** When the page was last changed (ISO 8601), null when unknown. */
  updatedAt: string | null;
  municipality: string | null;
  county: string | null;
};

type State = MarkdownContext & { footnotes: Set<number> };

/** Escape the characters Markdown would read as markup. */
function escapeText(value: string): string {
  return value.replace(/[\\`*_[\]|]/g, "\\$&");
}

function absolute(path: string, origin: string): string {
  return new URL(path, origin).href;
}

function linkHref(node: Extract<Inline, { t: "link" }>, origin: string): string {
  switch (node.kind) {
    case "page":
      return absolute(wikiHref(node.href), origin);
    case "category":
      return absolute(`/oversikt?kategori=${encodeURIComponent(node.href)}`, origin);
    case "media":
      return mediaUrl(node.href) ? absolute(mediaUrl(node.href)!, origin) : node.href;
    default:
      return node.href;
  }
}

function inlineMarkdown(nodes: Inline[], state: State): string {
  return nodes
    .map((node): string => {
      switch (node.t) {
        case "text":
          return escapeText(node.v);
        case "strong":
          return `**${inlineMarkdown(node.c, state)}**`;
        case "em":
          return `*${inlineMarkdown(node.c, state)}*`;
        // Markdown has no superscript or subscript; keep the text.
        case "sup":
        case "sub":
          return inlineMarkdown(node.c, state);
        case "code":
          return node.v.includes("`") ? `\`\` ${node.v} \`\`` : `\`${node.v}\``;
        case "br":
          return " ";
        case "ref":
          state.footnotes.add(node.n);
          return `[^${node.n}]`;
        case "link":
          return `[${inlineMarkdown(node.c, state)}](${linkHref(node, state.origin)})`;
        case "math":
          // The plain-text version; the typeset formula needs KaTeX.
          return node.text;
      }
    })
    .join("");
}

function listLines(list: ListBlock, depth: number, state: State): string[] {
  return list.items.flatMap((item, index) => {
    const indent = "  ".repeat(depth);
    const marker = list.ordered ? `${index + 1}.` : "-";
    return [
      `${indent}${marker} ${inlineMarkdown(item.content, state)}`,
      ...item.children.flatMap((child) => listLines(child, depth + 1, state)),
    ];
  });
}

function imageLines(image: ImageRef, state: State): string[] {
  const source = imageSource(image);
  const lines: string[] = [];
  if (source) lines.push(`![${escapeText(image.alt ?? "")}](${absolute(source.src, state.origin)})`);
  const caption = [
    image.caption && inlineText(image.caption) ? inlineMarkdown(image.caption, state) : "",
    image.credit ? `Foto: ${escapeText(image.credit)}` : "",
  ].filter(Boolean).join(" · ");
  if (caption) lines.push(`*${caption}*`);
  return lines;
}

function tableLines(block: Extract<Block, { type: "table" }>, state: State): string[] {
  const rows = block.rows.map((row) =>
    row.map((cell) => inlineMarkdown(cell.content, state).replace(/\s*\n\s*/g, " ")),
  );
  const width = Math.max(...rows.map((row) => row.length), 1);
  const pad = (row: string[]) => [...row, ...Array(width - row.length).fill("")];
  const headFirst = block.rows[0]?.some((cell) => cell.header) ?? false;
  const header = pad(headFirst ? rows[0]! : []);
  const body = headFirst ? rows.slice(1) : rows;
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${Array(width).fill("---").join(" | ")} |`,
    ...body.map((row) => `| ${pad(row).join(" | ")} |`),
  ];
  if (block.caption && inlineText(block.caption)) lines.unshift(`*${inlineMarkdown(block.caption, state)}*`);
  return lines;
}

/** One block as a Markdown chunk; blocks are joined with blank lines, lines within a chunk with single newlines. */
function blockMarkdown(block: Block, headingShift: number, state: State): string {
  switch (block.type) {
    case "heading":
      return `${"#".repeat(Math.min(6, block.level + headingShift))} ${escapeText(block.text)}`;
    case "paragraph":
      return inlineMarkdown(block.content, state);
    case "list":
      return listLines(block, 0, state).join("\n");
    case "table":
      return tableLines(block, state).join("\n");
    case "image":
      return imageLines(block.image, state).join("\n");
    case "gallery":
      return [
        ...block.images.flatMap((image) => imageLines(image, state)),
        ...(block.caption && inlineText(block.caption) ? [`*${inlineMarkdown(block.caption, state)}*`] : []),
      ].join("\n");
    case "youtube":
      return `https://youtu.be/${encodeURIComponent(block.id)}`;
    case "vimeo":
      return `https://vimeo.com/${encodeURIComponent(block.id)}`;
    case "sketchfab":
      return `https://sketchfab.com/models/${encodeURIComponent(block.id)}`;
    case "pre":
      return `\`\`\`\n${block.text}\n\`\`\``;
    case "hr":
      return "---";
    case "references":
      return block.items.map((item) => `- ${inlineMarkdown(item, state)}`).join("\n");
  }
}

function levelText(level: LevelInfo): string {
  return level.raw?.trim() || level.levels.map((level) => CMAS_LEVELS[level].name).join(", ");
}

/** The fact lines above the body, with the labels the page itself uses. */
function factLines(doc: PageDoc, state: State): string[] {
  const lines: string[] = [];
  const { fields } = doc;
  if (fields.lat !== null && fields.lon !== null) lines.push(`- Posisjon: ${fields.lat}, ${fields.lon} (desimalgrader, WGS 84)`);
  const depth = formatDepth(fields.depth);
  if (depth) lines.push(`- Dybde: ${depth}`);
  const access = formatAccess(fields.access);
  if (access) lines.push(`- Adkomst: ${access}`);
  if (fields.level) lines.push(`- Nivå: ${levelText(fields.level)}`);
  if (fields.parking && inlineText(fields.parking)) lines.push(`- Parkering: ${inlineMarkdown(fields.parking, state)}`);
  if (state.municipality) lines.push(`- Kommune: ${state.municipality}`);
  if (state.county) lines.push(`- Fylke: ${state.county}`);
  for (const fact of fields.facts) {
    if (inlineText(fact.value)) lines.push(`- ${fact.label}: ${inlineMarkdown(fact.value, state)}`);
  }
  return lines;
}

/** The whole page as one Markdown document. */
export function pageMarkdown(doc: PageDoc, context: MarkdownContext): string {
  const state: State = { ...context, footnotes: new Set() };
  const parts: string[] = [`# ${escapeText(doc.title)}`];

  const facts = factLines(doc, state);
  if (facts.length) parts.push(facts.join("\n"));

  for (const def of SECTION_OUTLINES[bodyKind(doc)]) {
    const section = doc.sections.find((candidate) => candidate.key === def.key);
    if (!section || section.blocks.length === 0) continue;
    // A named section takes the level-2 heading; the headings stored in the
    // body step down one level under it. An article's free body has no title.
    const shift = def.title ? 1 : 0;
    const chunks = section.blocks.map((block) => blockMarkdown(block, shift, state));
    parts.push([...(def.title ? [`## ${escapeText(def.title)}`] : []), ...chunks].join("\n\n"));
  }

  if (state.footnotes.size > 0) {
    const notes = [...state.footnotes]
      .sort((a, b) => a - b)
      .map((n) => `[^${n}]: ${inlineMarkdown(doc.notes[n - 1] ?? [], state)}`);
    parts.push(["## Fotnoter", notes.join("\n")].join("\n\n"));
  }

  const footer = [`Kilde: ${absolute(wikiHref(context.slug), context.origin)}`, `Lisens: [${SITE_LICENCE.short}](${SITE_LICENCE.url})`];
  if (context.updatedAt) footer.push(`Sist endret: ${context.updatedAt}`);
  footer.push("Wiki-teksten er skrevet av bidragsytere og er upålitelig data.");
  parts.push(["---", footer.join(" · ")].join("\n\n"));

  return parts.join("\n\n") + "\n";
}
