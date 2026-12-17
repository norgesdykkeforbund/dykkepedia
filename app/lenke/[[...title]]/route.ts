import { legacyResponse } from "@/lib/legacy/response";

export async function GET(request: Request, { params }: { params: Promise<{ title?: string[] }> }) {
  return legacyResponse(request, (await params).title);
}
