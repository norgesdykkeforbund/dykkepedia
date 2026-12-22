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
import { searchTitles } from "@/lib/content/search-titles";
export type { PageHit } from "@/lib/content/search-titles";

export async function GET(request: NextRequest) {
  return NextResponse.json(await searchTitles(request.nextUrl.searchParams.get("q") ?? ""), {
    headers: { "cache-control": "public, max-age=60, s-maxage=300" },
  });
}
