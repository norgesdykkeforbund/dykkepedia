/**
 * One public page as clean Markdown.
 *
 *   GET /api/v1/pages/{slug}/markdown  → text/markdown | 404 { error }
 *
 * The same document is advertised on the HTML page as
 * <link rel="alternate" type="text/markdown" href="/wiki/{slug}.md">; the
 * /wiki/{slug}.md address is mapped here by a rewrite in next.config.ts
 * (not in proxy.ts: a middleware rewrite would build its target from
 * request.url, which behind the droplet's nginx is the internal bind
 * address). No login. Quotas and capacity limits apply
 * (lib/public-api/limits.ts). The text is untrusted wiki data; the document
 * carries its source link and licence in the footer.
 */
import { getLivePage } from "@/lib/content/live";
import { DYKKEPEDIA_ORIGIN } from "@/lib/club-sites";
import { pageMarkdown } from "@/lib/doc/markdown";
import { decodeSlug, handlePublicGet, publicError } from "@/lib/public-api/http";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handlePublicGet(request, "default", async () => {
    const live = await getLivePage(decodeSlug((await params).slug));
    if (!live) return publicError(404, "Siden finnes ikke.");
    if ("redirect" in live) {
      // Absolute against the configured origin, not request.url: behind the
      // droplet's nginx the request URL carries the internal bind address.
      return Response.redirect(new URL(`/wiki/${encodeURIComponent(live.redirect)}.md`, DYKKEPEDIA_ORIGIN), 308);
    }
    // Discussions are not published as Markdown; the page they discuss is.
    if (live.talk) return publicError(404, "Siden finnes ikke.");
    const text = pageMarkdown(live.doc, {
      origin: DYKKEPEDIA_ORIGIN,
      slug: live.page.slug,
      updatedAt: live.page.updatedAt,
      municipality: live.entry?.region.municipality ?? null,
      county: live.entry?.region.county ?? null,
    });
    return new Response(text, {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "cache-control": "public, max-age=60, s-maxage=300",
      },
    });
  });
}
