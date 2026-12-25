/**
 * Current conditions for a place page: weather and sea forecast, tides and
 * recent history, from MET Norway, Kartverket and Open-Meteo (CC BY 4.0).
 *
 *   GET /api/v1/conditions/{slug}  → Conditions | 404 { error }
 *
 * No login. Stricter quotas apply because each uncached request fans out to
 * the external sources (lib/public-api/limits.ts). See /developers and
 * /openapi.json.
 */
import { conditionsForSlug } from "@/lib/public-api/conditions";
import { decodeSlug, handlePublicGet, json, publicError } from "@/lib/public-api/http";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handlePublicGet(request, "conditions", async () => {
    const conditions = await conditionsForSlug(decodeSlug((await params).slug));
    if (!conditions) return publicError(404, "Ukjent sted eller mangler posisjon.");
    return json(conditions, {
      headers: { "cache-control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=86400" },
    });
  });
}
