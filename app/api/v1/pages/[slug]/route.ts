/**
 * One public page by exact slug.
 *
 *   GET /api/v1/pages/{slug}  → Page | 404 { error }
 *
 * No login. See /developers and /openapi.json. Old titles and redirects are
 * not followed here; use the slug from the list endpoint.
 */
import { getPageBySlug, publicData } from "@/lib/public-api/catalog";
import { decodeSlug, handlePublicGet, json, publicError } from "@/lib/public-api/http";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handlePublicGet(request, "default", async () => {
    const page = getPageBySlug(await publicData(), decodeSlug((await params).slug));
    if (!page) return publicError(404, "Siden finnes ikke.");
    return json(page, { headers: { "cache-control": "public, max-age=60, s-maxage=300" } });
  });
}
