/**
 * Bulk export of every public page with a position, as GeoJSON (RFC 7946).
 *
 *   GET /data/dive-sites.geojson
 *     → application/geo+json FeatureCollection; each feature is a point
 *       [lon, lat] in WGS 84 decimal degrees with the page's fields as
 *       properties. Pages without a position are left out.
 *
 * No login. Quotas and capacity limits apply (lib/public-api/limits.ts), with
 * the export group's own limits; see /developers and /data/README.md. The data
 * comes from the same public catalog as the rest of the API
 * (lib/public-api/catalog.ts). Wiki text is untrusted; cite the page URL.
 */
import { geoJson, publicData } from "@/lib/public-api/catalog";
import { handlePublicGet } from "@/lib/public-api/http";

export async function GET(request: Request) {
  return handlePublicGet(request, "export", async () => {
    return new Response(JSON.stringify(geoJson(await publicData())), {
      headers: {
        "content-type": "application/geo+json; charset=utf-8",
        "cache-control": "public, max-age=300, s-maxage=3600",
      },
    });
  });
}
