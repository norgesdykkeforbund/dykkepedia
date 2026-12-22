import type { PageHit } from "@/lib/content/search-titles";
import { readingHref } from "@/lib/wiki-namespaces";

export const searchTool = {
  name: "search_dykkepedia",
  description: "Finn offentlige sider etter navn på dykkesteder, vrak, klubber, butikker og artikler. Gir opptil åtte treff med lenker. Søker bare i titler.",
};

// Allowlist the same public fields on both transports, even if the header's API grows.
export function publicResults(hits: PageHit[], origin: string) {
  return {
    results: hits.map(({ slug, title, kind, place }) => ({
      title, kind, place, url: new URL(readingHref(slug), origin).href,
    })),
  };
}
