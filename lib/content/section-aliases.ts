import type { PageKind } from "@/lib/content/types";
import { slugifyHeading, type Block } from "@/lib/doc/model";
import { PAGE_ANCHORS, SECTION_OUTLINES } from "@/lib/doc/page-doc";

// Browsers resolve fragments locally. Support MediaWiki's underscore spelling,
// repeated headings and the former fixed section titles alongside canonical IDs.
export function sectionAliases(kind: PageKind, blocks: Block[], source: Block[] = []) {
  const aliases = new Map<string, string[]>();
  const headings = blocks.filter(b => b.type === "heading");
  const taken = new Set([...PAGE_ANCHORS, ...headings.map(h => h.id)]);
  const original = new Map(source.flatMap(b => b.type === "heading" && b.originalAnchor ? [[b.id, b.originalAnchor] as const] : []));
  const used = new Set<string>();
  function add(id: string, alias: string) {
    if (taken.has(alias)) return;
    taken.add(alias);
    aliases.set(id, [...(aliases.get(id) ?? []), alias]);
  }
  for (const h of headings) {
    const base = h.originalAnchor ?? original.get(h.id) ?? h.text.trim().replace(/\s+/g, "_");
    let alias = base;
    for (let n = 2; used.has(alias); n++) alias = base + "_" + n;
    used.add(alias);
    if (alias) add(h.id, alias);
  }
  for (const h of headings) {
    if (h.level !== 2) continue;
    const def = SECTION_OUTLINES[kind].find(section => section.match?.test(h.text.toLocaleLowerCase("nb-NO").trim()));
    if (def) add(h.id, slugifyHeading(def.title));
  }
  return aliases;
}
