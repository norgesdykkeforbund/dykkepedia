/**
 * Public pages ordered by straight-line distance from a position.
 *
 *   GET /api/v1/nearby?lat=60.39&lon=5.32&radiusKm=10&kind=wreck&limit=20
 *     → { items: (Page & { distanceKm })[], total }
 *
 * Distances are straight-line, not routes. No login. See /developers and
 * /openapi.json.
 */
import { nearbyPages, publicData } from "@/lib/public-api/catalog";
import { validCoordinates } from "@/lib/geo";
import { handlePublicGet, json, kindOf, publicError } from "@/lib/public-api/http";

const MAX_RADIUS_KM = 100;
const MAX_RESULTS = 100;

export async function GET(request: Request) {
  return handlePublicGet(request, "default", async () => {
    const params = new URL(request.url).searchParams;
    const rawLat = params.get("lat")?.trim();
    const rawLon = params.get("lon")?.trim();
    const rawRadius = params.get("radiusKm")?.trim();
    if (!rawLat || !rawLon || !rawRadius) return publicError(400, "lat, lon og radiusKm er påkrevd.");
    const lat = Number(rawLat);
    const lon = Number(rawLon);
    const radiusKm = Number(rawRadius);
    if (!validCoordinates(lat, lon)) return publicError(400, "lat og lon må være gyldige koordinater.");
    if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_RADIUS_KM) {
      return publicError(400, `radiusKm må være et tall mellom 0 og ${MAX_RADIUS_KM}.`);
    }
    const rawLimit = params.get("limit");
    const limit = rawLimit === null ? 20 : Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RESULTS) {
      return publicError(400, `limit må være et heltall mellom 1 og ${MAX_RESULTS}.`);
    }
    const kind = kindOf(params);
    if ("error" in kind) return publicError(400, kind.error);
    const data = await publicData();
    const result = nearbyPages(data, { lat, lon, radiusKm, kind: kind.value ?? undefined, limit });
    return json(result, { headers: { "cache-control": "public, max-age=60, s-maxage=300" } });
  });
}
