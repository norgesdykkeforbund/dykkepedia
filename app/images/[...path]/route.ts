import { legacyImage } from "@/lib/legacy/media";

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const location = legacyImage((await params).path);
  return location ? new Response(null, { status: 308, headers: { location } }) : new Response(null, { status: 404 });
}
