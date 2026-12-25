/**
 * Public archive photos, with filtering and pagination.
 *
 *   GET /api/v1/photos?slug=Spring&limit=50&offset=0
 *     → { items: Photo[], total, limit, offset }
 *
 * No login. `taken` is nullable camera local time; `uploaded` is UTC.
 * Associations may be historical. See /developers and /openapi.json.
 */
import { listPhotos, publicData } from "@/lib/public-api/catalog";
import { handlePublicGet, json, paginationOf, publicError } from "@/lib/public-api/http";

export async function GET(request: Request) {
  return handlePublicGet(request, "default", async () => {
    const params = new URL(request.url).searchParams;
    const pagination = paginationOf(params);
    if ("error" in pagination) return publicError(400, pagination.error);
    const data = await publicData();
    const result = listPhotos(data, { slug: params.get("slug")?.trim() || undefined, ...pagination.value });
    return json({ ...result, ...pagination.value }, {
      headers: { "cache-control": "public, max-age=300, s-maxage=3600" },
    });
  });
}
