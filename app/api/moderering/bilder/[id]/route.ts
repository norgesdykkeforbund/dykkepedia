/**
 * For the owner: a check-in photo or a page picture whether hidden or not,
 * so /moderering can show what it hides. Requires an administrator session; never cached.
 *
 *   GET /api/moderering/bilder/:id          → the small copy of check-in photo :id
 *   GET /api/moderering/bilder/:id?stor=1   → its large copy
 *   GET /api/moderering/bilder/:id?side=1   → page picture :id (with &stor=1 the large copy)
 */
import { NextResponse, type NextRequest } from "next/server";
import { moderatorPhoto } from "@/lib/checkins/store";
import { fail } from "@/lib/guards";
import { moderatorRefusal } from "@/lib/moderation";
import { moderatorPagePicture } from "@/lib/page-pictures";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const refused = await moderatorRefusal(request);
  if (refused) return refused;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return fail(404, "Fant ikke bildet.");
  const size = request.nextUrl.searchParams.get("stor") === "1" ? "stor" : "liten";
  const bytes = request.nextUrl.searchParams.get("side") === "1" ? await moderatorPagePicture(id, size) : await moderatorPhoto(id, size);
  if (!bytes) return fail(404, "Fant ikke bildet.");
  return new NextResponse(bytes as Uint8Array<ArrayBuffer>, { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store" } });
}
