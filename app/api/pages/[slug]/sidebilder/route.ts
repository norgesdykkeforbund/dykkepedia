/**
 * Upload one picture to put into a page's text in the editor. It waits,
 * seen only by its uploader, until a saved version of the page uses it
 * (lib/page-pictures.ts), and is swept away after a day if none does.
 *
 *   POST /api/pages/:slug/sidebilder  multipart: large, small, credit, keepGps ("1"/"0"), website (empty)
 *        → { photo: { id, width, height, takenAt, gpsKept } }
 *
 * The same upload, checks and limits as check-in photos (lib/upload/receive.ts).
 * Places and articles, and a page being made: then `:slug` is the address
 * its name gives, which no page may have yet. Not discussions.
 */
import { currentAccount } from "@/lib/accounts/session";
import { isProjectSlug } from "@/lib/wiki-namespaces";
import { NextResponse, type NextRequest } from "next/server";
import { findLiveSlug, getLivePage } from "@/lib/content/live";
import { cleanTitle, slugForTitle, titleProblem } from "@/lib/doc/new-page";
import { fail, rememberVisitor, sameOrigin } from "@/lib/guards";
import { storePendingPicture, sweepPagePictures } from "@/lib/page-pictures";
import { editingAvailable } from "@/lib/revisions";
import { receivePhoto } from "@/lib/upload/receive";

type Params = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const refused = sameOrigin(request);
  if (refused) return refused;
  const asked = (await params).slug;
  const live = await getLivePage(asked);
  if (live && "redirect" in live) return fail(404, "Fant ikke siden.");
  if (live && isProjectSlug(live.page.slug) && !(await currentAccount(request))?.admin) return fail(403, "Krever administratortilgang.");
  if (live?.talk) return fail(400, "Bilder kan ikke legges inn i en diskusjon.");
  const slug = live ? live.page.slug : await newPageSlug(asked);
  if (!slug) return fail(404, "Fant ikke siden.");
  if (!editingAvailable) return fail(503, "Bilder er ikke satt opp på denne serveren.");

  const received = await receivePhoto(request, slug);
  if ("refused" in received) return received.refused;
  const { visitor, photo } = received;

  await sweepPagePictures().catch((error) => console.error("Sweeping page pictures failed", error));
  const id = await storePendingPicture(photo);
  return rememberVisitor(NextResponse.json({ photo: { id, width: photo.width, height: photo.height, takenAt: photo.takenAt, gpsKept: photo.gpsKept } }), visitor);
}

/** The address of a page being made, when `asked` is one its name could give and no page has that name. */
async function newPageSlug(asked: string): Promise<string | null> {
  const title = cleanTitle(asked.replaceAll("_", " "));
  if (titleProblem(title) || (await findLiveSlug(title))) return null;
  return slugForTitle(title);
}
