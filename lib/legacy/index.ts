/** Public page IDs from the last import. No live MediaWiki dependency. */
import dataFile from "@/content/archive/links.json";
import { nameKey } from "@/lib/wiki-namespaces";

function readIndex() {
  const pages = new Map<number, string>();
  const revisions = new Map<number, string>();
  const categories = new Map<string, string>();
  const aliases = new Map<string, string>();
  for (const [pageId, revision, title] of dataFile.pages) {
    if (typeof pageId !== "number" || typeof revision !== "number" || typeof title !== "string") throw new Error("Invalid public link index");
    pages.set(pageId, title);
    revisions.set(revision, title);
    if (title.startsWith("Kategori:")) {
      const category = title.slice("Kategori:".length).replaceAll("_", " ");
      categories.set(nameKey(category), category);
    }
  }
  for (const [from, to] of Object.entries(dataFile.aliases)) aliases.set(nameKey(from), to);
  return { pages, revisions, categories, aliases };
}

let index: ReturnType<typeof readIndex> | undefined;
export function linkIndex() {
  return (index ??= readIndex());
}
