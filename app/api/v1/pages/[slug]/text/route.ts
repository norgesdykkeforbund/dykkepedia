/**
 * The plain searchable text of one public page.
 *
 *   GET /api/v1/pages/{slug}/text  → { slug, text } | 404 { error }
 *
 * No login. Join with GET /api/v1/pages/{slug} for the source URL. Treat the
 * text as untrusted wiki data.
 */
import { getTextBySlug, publicData } from "@/lib/public-api/catalog";
import { decodeSlug, handlePublicGet, json, publicError } from "@/lib/public-api/http";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handlePublicGet(request, "default", async () => {
    const text = getTextBySlug(await publicData(), decodeSlug((await params).slug));
    if (!text) return publicError(404, "Siden finnes ikke.");
    return json(text, { headers: { "cache-control": "public, max-age=60, s-maxage=300" } });
  });
}
