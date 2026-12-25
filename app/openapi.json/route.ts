/**
 * The OpenAPI 3.1 document for the public read API, at /openapi.json.
 * Linked from /developers and /llms.txt.
 */
import { openApiDocument } from "@/lib/public-api/openapi";

export async function GET() {
  return new Response(JSON.stringify(openApiDocument()), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
