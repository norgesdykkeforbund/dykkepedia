/**
 * Pages by name, for the search in the site header and the WebMCP tool.
 *
 *   GET /api/sok?q=steine  → [{ slug, title, kind, place, lat, lon }]
 *
 * Titles that start with the query come first, then titles that contain it.
 * Places, clubs and shops carry a position so the search can show them on
 * the map; articles have none.
 *
 * Browsers cannot set a User-Agent from script, so the WebMCP tool is
 * limited by address only (lib/public-api/limits.ts); the header search
 * debounces its requests, far under the quota.
 */
import { NextResponse } from "next/server";
import { searchTitles } from "@/lib/content/search-titles";
import { addressOf, publicError } from "@/lib/public-api/http";
import { checkRate, recordRejection, sokLimit } from "@/lib/public-api/limits";
import { identifyUserAgent } from "@/lib/public-api/identify";
export type { PageHit } from "@/lib/content/search-titles";

export async function GET(request: Request) {
  const address = addressOf(request);
  const rate = checkRate(`sok:${address}`, sokLimit());
  if (rate.limited) {
    recordRejection("sok", identifyUserAgent(request.headers.get("user-agent")));
    return publicError(429, "For mange søk på kort tid. Prøv igjen senere.", rate.retryAfterSeconds);
  }
  return NextResponse.json(await searchTitles(new URL(request.url).searchParams.get("q") ?? ""), {
    headers: { "cache-control": "public, max-age=60, s-maxage=300" },
  });
}
