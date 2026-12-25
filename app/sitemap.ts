import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { projectArticles } from "@/lib/content/archive";
import { getLiveArticles, getLiveEntries } from "@/lib/content/live";
import { canIndex, canonicalOrigin } from "@/lib/publication";
import { readingHref } from "@/lib/wiki-namespaces";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!canIndex((await headers()).get("host"))) return [];
  const [entries, articles] = await Promise.all([getLiveEntries(), getLiveArticles()]);
  const paths = new Set(["/", "/oversikt", "/om", "/developers"]);
  for (const { slug } of [...entries, ...articles, ...projectArticles()]) {
    if (slug !== "Forside") paths.add(readingHref(slug));
  }
  return [...paths].map(path => ({ url: canonicalOrigin + path }));
}
