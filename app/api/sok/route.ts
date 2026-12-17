/**
 * Pages by name, for the search in the site header.
 *
 *   GET /api/sok?q=steine  → [{ slug, title, kind, place, lat, lon }]
 *
 * Titles that start with the query come first, then titles that contain it.
 * Places, clubs and shops carry a position so the search can show them on
 * the map; articles have none.
 */
import { NextResponse, type NextRequest } from "next/server";
import type { PageKind } from "@/lib/content/types";
import { projectArticles } from "@/lib/content/archive";
import { clubSiteOfPage } from "@/lib/club-sites";
import { getLiveArticles, getLiveEntries } from "@/lib/content/live";

export type PageHit = { slug: string; title: string; kind: PageKind; place: string | null; lat: number | null; lon: number | null };

const LIMIT = 8;

function normalize(value: string) {
  return value.toLocaleLowerCase("nb-NO").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export async function GET(request: NextRequest) {
  const q = normalize((request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60));
  if (q.length < 2) return NextResponse.json([]);
  const [entries, allArticles] = await Promise.all([getLiveEntries(), getLiveArticles()]);
  // A club's own pages are read in tabs at /klubb/… (lib/club-sites.ts).
  const articles = [...allArticles.filter((article) => !clubSiteOfPage(article.slug)), ...projectArticles()];
  const pages: PageHit[] = [
    ...entries.map((entry) => ({
      slug: entry.slug,
      title: entry.title,
      kind: entry.kind as PageKind,
      place: [entry.region.municipality, entry.region.county].filter(Boolean).join(", ") || null,
      lat: entry.lat,
      lon: entry.lon,
    })),
    ...articles.map((article) => ({ slug: article.slug, title: article.title, kind: "article" as const, place: null, lat: null, lon: null })),
  ];
  const starts: PageHit[] = [];
  const contains: PageHit[] = [];
  for (const page of pages) {
    const title = normalize(page.title);
    if (title.startsWith(q)) starts.push(page);
    else if (title.includes(q)) contains.push(page);
  }
  const byTitle = (a: PageHit, b: PageHit) => a.title.localeCompare(b.title, "nb");
  return NextResponse.json([...starts.sort(byTitle), ...contains.sort(byTitle)].slice(0, LIMIT), {
    headers: { "cache-control": "public, max-age=60, s-maxage=300" },
  });
}
