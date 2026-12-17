import { escapedAnchor } from "@/lib/wiki-namespaces";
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
  const imported = source.filter(b => b.type === "heading");
  const changed = imported.length === headings.length ? headings.filter((h, i) => h.text !== imported[i].text) : [];
  const used = new Set<string>();
  const sources = headings.find(h => /^(referanser|kilder)$/i.test(h.text.trim()));
  function add(id: string, alias: string) {
    if (taken.has(alias)) return;
    taken.add(alias);
    aliases.set(id, [...(aliases.get(id) ?? []), alias]);
  }
  for (const [i, h] of headings.entries()) {
    const base = h.originalAnchor ?? original.get(h.id) ?? h.text.trim().replace(/\s+/g, "_");
    let alias = base;
    for (let n = 2; used.has(alias); n++) alias = base + "_" + n;
    used.add(alias);
    if (!alias) continue;
    add(h.id, alias);
    add(h.id, escapedAnchor(alias));
    // Keep a bookmark when the only outline change is a heading rename.
    // Inserted, moved or removed sections are too ambiguous to match by index.
    if (changed.length === 1 && changed[0] === h && imported[i].level === h.level) {
      const before = imported[i].originalAnchor ?? imported[i].text.trim().replace(/\s+/g, "_");
      add(h.id, before);
      add(h.id, escapedAnchor(before));
    }
    // A footnote originally in a heading is now a list item under Referanser.
    // Its links still point to the heading and the corresponding sources.
    if (h.originalAnchor || original.has(h.id)) {
      for (const match of base.matchAll(/\[(\d+)\]/g)) {
        add(h.id, "cite_ref-" + match[1]);
        if (sources) add(sources.id, "cite_note-" + match[1]);
      }
    }
  }
  for (const h of headings) {
    if (h.level !== 2) continue;
    const def = SECTION_OUTLINES[kind].find(section => section.match?.test(h.text.toLocaleLowerCase("nb-NO").trim()));
    if (def) add(h.id, slugifyHeading(def.title));
  }
  return aliases;
}
