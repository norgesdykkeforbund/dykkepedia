import type { Block } from "@/lib/doc/model";

// Fragments are never sent to the server. Keep existing links working in
// the HTML, including reference numbers MediaWiki put inside two headings.
const spring = new Map<string, string[]>([
  ["viktig", ["Viktig"]],
  ["fiskebåten-spring", ["Fiskebåten_Spring"]],
  ["historie", ["Historie"]],
  ["historien-av-skovheim", ["Historien_av_Skovheim_[1]"]],
  ["sjøforklaringen", ["Sjøforklaringen_[2]"]],
  ["bakgrunn", ["Bakgrunn"]],
  ["kjørerute", ["Kjørerute"]],
  ["dykking", ["Dykking", "dykket"]],
  ["linker", ["Linker", "lenker-og-kilder"]],
  ["video", ["Video", "film-og-bilder"]],
  ["notat-om-bilder", ["Notat_om_bilder"]],
  ["nivå", ["Nivå"]],
  ["kart", ["Kart"]],
  ["referanser", ["Referanser"]],
]);

export function sectionAliases(slug: string, blocks: Block[]) {
  if (slug !== "Spring") return;
  const ids = new Set(blocks.flatMap((b) => b.type === "heading" ? [b.id] : []));
  return new Map([...spring].map(([target, aliases]) => [target, aliases.filter((id) => !ids.has(id))]));
}
