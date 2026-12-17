import { legacyResponse } from "@/lib/legacy/response";

// Literal slashes in old titles. Next matches /[slug]/historikk and /rediger first.
export async function GET(request: Request, { params }: { params: Promise<{ parts: string[] }> }) {
  return legacyResponse(request, (await params).parts);
}
