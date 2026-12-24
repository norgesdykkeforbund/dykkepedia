/**
 * Corrections to imported page documents, curated by the owner page by page
 * and applied as transparent data fixes: no revision is saved, so nothing
 * appears in a page's history. reconvert.ts re-applies them to fresh converter
 * output before comparing (so a reconversion keeps them), and
 * scripts/wiki/apply-hand-fixes.ts applies them to content/docs.json directly.
 *
 * Every fix is guarded by exact text and idempotent: re-applying it to an
 * already-fixed document changes nothing.
 */
import type { Tag } from "@/lib/content/types";
import { type Inline, inlineText } from "@/lib/doc/model";
import type { PageDoc } from "@/lib/doc/page-doc";

export const HAND_FIXES: Record<string, (doc: PageDoc) => void> = {};

// d24cc34 (2026-12-03): six lake sites lie in fresh water.
for (const slug of ["Aardal", "Hornindalsvatnet", "Høvdingen", "Hydro", "Kilde2", "Tinn"]) {
  HAND_FIXES[slug] = (doc) => {
    if (!doc.fields.categories.includes("Ferskvann")) doc.fields.categories.push("Ferskvann");
    doc.fields.tags = [...new Set<Tag>([...doc.fields.tags, "freshwater"])].sort();
  };
}

/** Adjacent plain text nodes coalesce, as the editor's own paragraph join leaves them. */
function coalesceTexts(nodes: Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const node of nodes) {
    const previous = out[out.length - 1];
    if (previous?.t === "text" && node.t === "text") previous.v += node.v;
    else out.push({ ...node });
  }
  return out;
}

/**
 * Join one pair of adjacent paragraphs into a single paragraph, keeping their
 * inline nodes with one space between. `guard` names the exact texts; the first
 * matching pair in a section is joined, and nothing else is touched.
 */
function joinParagraphs(doc: PageDoc, guard: (a: string, b: string) => boolean): void {
  for (const section of doc.sections) {
    const blocks = section.blocks;
    for (let i = 0; i + 1 < blocks.length; i++) {
      const first = blocks[i];
      const second = blocks[i + 1];
      if (first.type !== "paragraph" || second.type !== "paragraph") continue;
      if (!guard(inlineText(first.content), inlineText(second.content))) continue;
      const content = coalesceTexts([...first.content, { t: "text", v: " " }, ...second.content]);
      blocks.splice(i, 2, { type: "paragraph", content });
      return;
    }
  }
}

/** Drop paragraph blocks whose text a guard names exactly (import artifacts such as missing-media notes). */
function dropParagraphs(doc: PageDoc, guard: (text: string) => boolean): void {
  for (const section of doc.sections) {
    const blocks = section.blocks;
    for (let i = blocks.length - 1; i >= 0; i--) {
      const block = blocks[i];
      if (block.type === "paragraph" && guard(inlineText(block.content))) blocks.splice(i, 1);
    }
  }
}

/**
 * Strip the missing-media label («Bildet mangler: » / «Videoen mangler. ») from
 * a note, keeping its caption as a plain paragraph. A note is one em holding
 * the label text node and then the caption nodes; the em is unwrapped.
 */
function stripNoteLabel(doc: PageDoc, guard: (text: string) => boolean): void {
  for (const section of doc.sections) {
    for (const block of section.blocks) {
      if (block.type !== "paragraph" || !guard(inlineText(block.content))) continue;
      const em = block.content[0];
      if (block.content.length === 1 && em.t === "em" && em.c[0]?.t === "text" && /^(Bildet mangler: |Videoen mangler\. )$/.test(em.c[0].v)) {
        block.content = coalesceTexts(em.c.slice(1));
      }
    }
  }
}

// 2026-12-24 (owner): Gisund Dykkerklubb's «Info» text reads as one paragraph.
// The import left it as two sentences with a «Bildet mangler» line for the club
// logo (not in the archive) between them. Merge the sentences, drop the note.
// Both sentences are a single italic run each, so the join keeps one run.
HAND_FIXES["Gisund_Dykkerklubb"] = (doc) => {
  dropParagraphs(doc, (text) => text.startsWith("Bildet mangler: Gisund klubblogo"));
  for (const section of doc.sections) {
    const blocks = section.blocks;
    for (let i = 0; i + 1 < blocks.length; i++) {
      const first = blocks[i];
      const second = blocks[i + 1];
      if (first.type !== "paragraph" || second.type !== "paragraph") continue;
      const a = inlineText(first.content);
      const b = inlineText(second.content);
      if (!a.endsWith("på Finnsnes hotell.") || b !== "Velkommen til oss.") continue;
      blocks.splice(i, 2, { type: "paragraph", content: [{ t: "em", c: [{ t: "text", v: `${a} ${b}` }] }] });
      return;
    }
  }
};

// 2026-12-24 (owner, advisor triage): three sentences the source split across a
// blank line mid-sentence. Exact text guards; one space between, inline nodes kept.
HAND_FIXES["Divestore_Gylte_Dykkersenter_AS"] = (doc) =>
  joinParagraphs(doc, (a, b) => a.endsWith("og egen Onsdagsklubb") && b.startsWith("med bryggevakt tar seg av sikkerheten"));

HAND_FIXES["Helleneset"] = (doc) =>
  joinParagraphs(doc, (a, b) => a === "Gå ut langs rekkverket som du kan se" && b === "går ut i sjøen bak svømmebassenget");

HAND_FIXES["Trellevika"] = (doc) =>
  joinParagraphs(doc, (a, b) => a.endsWith("Her må det påregnes litt klatring") && b.startsWith("over store molostener"));

// 2026-12-24 (owner): missing-media notes, handled as content policy rather
// than dropped by regex — credits and descriptions are preserved where they
// carry real content, redundant labels are removed.

// Kleppesjøen: keep the photographer credits, drop only the «Bildet mangler: » label.
HAND_FIXES["Kleppesjøen"] = (doc) =>
  stripNoteLabel(doc, (text) => text === "Bildet mangler: Foto: Matt Duke" || text === "Bildet mangler: Foto: Grzegorz Marsicki");

// Short_Sunderland: the note's caption is a real 3D-model description with
// NTNU project attribution; drop only the «Videoen mangler. » label, in place.
HAND_FIXES["Short_Sunderland"] = (doc) => stripNoteLabel(doc, (text) => text.startsWith("Videoen mangler. 3D fotogrammetri-modell"));

// Bremsund: drop both notes; the «Oversiktskart:» / «Detaljkart:» labels stay
// as separate paragraphs (the maps themselves are not in the archive).
HAND_FIXES["Bremsund"] = (doc) =>
  dropParagraphs(doc, (text) => text === "Bildet mangler: Bremsund" || text === "Bildet mangler: Risør undervannsklubb");

// Moloen and Skaddene: drop the map-caption notes and the club-name notes —
// the Luftfylling paragraph already names Risør undervannsklubb itself.
HAND_FIXES["Moloen"] = (doc) =>
  dropParagraphs(doc, (text) => text === "Bildet mangler: Moloen i Risør" || text === "Bildet mangler: Risør undervannsklubb");

HAND_FIXES["Skaddene"] = (doc) =>
  dropParagraphs(doc, (text) => text === "Bildet mangler: Bremsund" || text === "Bildet mangler: Risør undervannsklubb");
