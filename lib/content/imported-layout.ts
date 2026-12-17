import { isDeepStrictEqual } from "node:util";
import { getImportedDoc } from "@/lib/content/load";
import { bodyKind, fixedSections, SECTION_OUTLINES, type PageDoc } from "@/lib/doc/page-doc";
import type { Block } from "@/lib/doc/model";

/**
 * A writer may have moved a named subsection into an empty standard section.
 * Accept the new section title only when its complete contents match one
 * original section and projecting the rename reproduces the entire saved body.
 */
function renamedSection(saved: PageDoc, expected: PageDoc["sections"], blocks: Block[]) {
  const targets = saved.sections.filter((s, i) => s.blocks.length && !expected[i].blocks.length);
  if (targets.length !== 1) return null;
  const target = targets[0];
  const title = SECTION_OUTLINES[saved.kind].find(s => s.key === target.key)?.title;
  if (!title) return null;
  const matches = blocks.flatMap((b, i) => {
    if (b.type !== "heading" || b.level !== 2) return [];
    const end = i + 1 + target.blocks.length;
    const next = blocks[end];
    if (next && (next.type !== "heading" || next.level !== 2)) return [];
    return isDeepStrictEqual(blocks.slice(i + 1, end), target.blocks) ? [b] : [];
  });
  if (matches.length !== 1) return null;
  const renamed = blocks.map(b => b === matches[0] ? { ...b, text: title } : b);
  return isDeepStrictEqual(fixedSections(saved.kind, saved.title, renamed, true), saved.sections) ? renamed : null;
}

/**
 * Read a fixed-outline edit against its ordered import. Project the original
 * blocks through the previous section rules to get a one-to-one correspondence.
 * Accept paragraph edits in place, a new lead before an unchanged first
 * block, and gallery permutations. Keep ambiguous structural edits intact.
 */
export function orderedRevision(saved: PageDoc, source?: PageDoc): PageDoc {
  if (!source || saved.kind !== source.kind || bodyKind(saved) === "article" || bodyKind(source) !== "article") return saved;
  const blocks = source.sections[0].blocks;
  const expected = fixedSections(source.kind, source.title, blocks, true);
  const replacements = new Map<Block, Block>();
  if (expected.length !== saved.sections.length) return saved;
  const renamed = renamedSection(saved, expected, blocks);
  if (renamed) return { ...saved, sections: [{ key: "tekst", blocks: renamed }] };
  const extra = saved.sections[0].blocks.length - expected[0].blocks.length;
  const lead = saved.sections[0].blocks.slice(0, Math.max(0, extra));
  if (lead.length && (blocks[0] !== expected[0].blocks[0] || !blocks.length ||
      !isDeepStrictEqual(blocks[0], saved.sections[0].blocks[extra]) ||
      lead.some(block => block.type !== "paragraph"))) return saved;
  for (const [i, section] of expected.entries()) {
    const actual = saved.sections[i];
    const offset = i === 0 ? lead.length : 0;
    if (section.key !== actual.key || section.blocks.length + offset !== actual.blocks.length) return saved;
    for (const [j, original] of section.blocks.entries()) {
      const edited = actual.blocks[j + offset];
      if (original.type === "heading" && edited.type === "heading") {
        if (original.text !== edited.text || original.level !== edited.level) return saved;
      } else if (original.type === "paragraph" && edited.type === "paragraph") {
        if (!isDeepStrictEqual(original, edited)) {
          // A paragraph moved from elsewhere is not an in-place rewrite.
          if (blocks.some(block => isDeepStrictEqual(block, edited))) return saved;
          replacements.set(original, edited);
        }
      } else if (original.type === "gallery" && edited.type === "gallery") {
        // Only the sequence may differ. Captions, duplicates and credits count.
        const sorted = (images: typeof original.images) => images.map(image => JSON.stringify(image)).sort();
        if (!isDeepStrictEqual({ ...original, images: sorted(original.images) }, { ...edited, images: sorted(edited.images) })) return saved;
        replacements.set(original, edited);
      } else if (!isDeepStrictEqual(original, edited)) return saved;
    }
  }
  return { ...saved, sections: [{ key: "tekst", blocks: [...lead, ...blocks.map(block => replacements.get(block) ?? block)] }] };
}

export function currentDocument(slug: string, saved: PageDoc) {
  if (bodyKind(saved) === "article") return saved;
  return orderedRevision(saved, getImportedDoc(slug)?.doc);
}
