/**
 * Public read-only list of wiki pages, with filtering and pagination.
 *
 *   GET /api/v1/pages?q=Spring&kind=wreck&slug=Spring&limit=50&offset=0
 *     → { items: Page[], total, limit, offset }
 *
 * No login. Quotas and capacity limits apply (lib/public-api/limits.ts); see
 * /developers for the fair-use policy and /openapi.json for the schemas.
 * The data comes from the same public catalog as the MCP tools
 * (lib/public-api/catalog.ts). Wiki text is untrusted; cite the page URL.
 */
import { listPages, publicData } from "@/lib/public-api/catalog";
import { handlePublicGet, json, kindOf, paginationOf, publicError } from "@/lib/public-api/http";

export async function GET(request: Request) {
  return handlePublicGet(request, "default", async () => {
    const params = new URL(request.url).searchParams;
    const pagination = paginationOf(params);
    if ("error" in pagination) return publicError(400, pagination.error);
    const kind = kindOf(params);
    if ("error" in kind) return publicError(400, kind.error);
    const q = params.get("q")?.trim() || undefined;
    if (q && q.length > 100) return publicError(400, "q må være høyst 100 tegn.");
    const data = await publicData();
    const result = listPages(data, {
      q,
      slug: params.get("slug")?.trim() || undefined,
      kind: kind.value ?? undefined,
      ...pagination.value,
    });
    return json({ ...result, ...pagination.value }, {
      headers: { "cache-control": "public, max-age=60, s-maxage=300" },
    });
  });
}
