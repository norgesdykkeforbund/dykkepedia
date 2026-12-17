/**
 * For the owner: the newest comments with their check-ins, the newest
 * pictures uploaded into pages, and hiding or showing a comment, a single
 * photo or a page picture. Requires an administrator session (lib/moderation.ts).
 *
 *   GET  /api/moderering                          → { comments, pictures }
 *   POST /api/moderering { id, hidden }           → { ok }   a comment (its photos go with it)
 *   POST /api/moderering { photo, hidden }        → { ok }   one check-in photo
 *   POST /api/moderering { pagePicture, hidden }  → { ok }   one picture in a page; the page is rebuilt without it
 */
import { NextResponse, type NextRequest } from "next/server";
import { recentComments, setCommentHidden } from "@/lib/community";
import { setPhotoHidden } from "@/lib/checkins/store";
import { fail, readJson, sameOrigin } from "@/lib/guards";
import { moderatorRefusal } from "@/lib/moderation";
import { recentPagePictures, setPagePictureHidden } from "@/lib/page-pictures";
import { revalidatePage } from "@/lib/page-saves";

export async function GET(request: NextRequest) {
  const refused = await moderatorRefusal(request);
  if (refused) return refused;
  const [comments, pictures] = await Promise.all([recentComments(), recentPagePictures()]);
  return NextResponse.json({ comments, pictures }, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(request: NextRequest) {
  const refused = sameOrigin(request) ?? await moderatorRefusal(request);
  if (refused) return refused;
  const body = await readJson<{ id?: unknown; photo?: unknown; pagePicture?: unknown; hidden?: unknown }>(request, 1000);
  if (typeof body?.hidden !== "boolean") return fail(400, "Ugyldig forespørsel.");
  if (body.pagePicture !== undefined) {
    const picture = Number(body.pagePicture);
    if (!Number.isInteger(picture)) return fail(400, "Ugyldig forespørsel.");
    const slug = await setPagePictureHidden(picture, body.hidden);
    if (!slug) return fail(404, "Fant ikke bildet.");
    revalidatePage(slug);
    return NextResponse.json({ ok: true });
  }
  if (body.photo !== undefined) {
    const photo = Number(body.photo);
    if (!Number.isInteger(photo)) return fail(400, "Ugyldig forespørsel.");
    return (await setPhotoHidden(photo, body.hidden)) ? NextResponse.json({ ok: true }) : fail(404, "Fant ikke bildet.");
  }
  const id = Number(body.id);
  if (!Number.isInteger(id)) return fail(400, "Ugyldig forespørsel.");
  return (await setCommentHidden(id, body.hidden)) ? NextResponse.json({ ok: true }) : fail(404, "Fant ikke kommentaren.");
}
