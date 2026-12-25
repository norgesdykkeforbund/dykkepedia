/**
 * Conditions for the panel on place pages (components/conditions/conditions-panel.tsx).
 *
 *   GET /api/conditions/{slug}  → Conditions | 404 { error }
 *
 * This route predates the versioned public API and serves the site's own
 * readers: one fetch per page view, browser-cached for fifteen minutes.
 * Since browsers cannot set a User-Agent from script, it is limited by
 * address only (lib/public-api/limits.ts, PUBLIC_API_CONDITIONS_PANEL_RPM),
 * which bounds its fan-out to MET Norway, Kartverket and Open-Meteo without
 * holding reading to the agent quotas. The documented, strictly tiered
 * endpoint for agents is /api/v1/conditions/{slug}; both share
 * lib/public-api/conditions.ts and the capacity guard.
 */
import { NextResponse } from "next/server";
import { conditionsForSlug } from "@/lib/public-api/conditions";
import { decodeSlug, handlePublicGet, publicError } from "@/lib/public-api/http";
import { conditionsPanelLimit } from "@/lib/public-api/limits";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handlePublicGet(request, "conditions", async () => {
    const conditions = await conditionsForSlug(decodeSlug((await params).slug));
    if (!conditions) return publicError(404, "Ukjent sted eller mangler posisjon.");
    return NextResponse.json(conditions, {
      headers: { "cache-control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=86400" },
    });
  }, { rate: { prefix: "conditions-panel", limit: conditionsPanelLimit() } });
}
