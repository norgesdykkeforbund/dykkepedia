/**
 * Create a page.
 *
 *   POST /api/pages  { kind, title, doc, comment?, preview? }  → { slug } | { detail }
 *
 * The name gives the address (`/wiki/Name_With_Underscores`); a name that
 * any page already has, as written or as an old address that redirects, is
 * refused. The document is checked against an empty page of the kind.
 * Pictures uploaded while making it (POST /api/pages/:name/sidebilder) are
 * this visitor's waiting ones; saving moves them to the page and claims them.
 */
import { currentAccount } from "@/lib/accounts/session";
import { NextResponse, type NextRequest } from "next/server";
import { getArchivePicture } from "@/lib/content/load";
import { findLiveSlug, getMediaPaths } from "@/lib/content/live";
import { NEEDS_POSITION, NEW_KINDS, cleanTitle, slugForTitle, titleProblem } from "@/lib/doc/new-page";
import { buildFromDoc, newDoc } from "@/lib/doc/page-doc";
import { uploadIdsIn, uploadsInDoc } from "@/lib/doc/uploads";
import { InvalidDoc, validateDoc } from "@/lib/doc/validate";
import { clientAddress, fail, rateLimited, readJson, sameOrigin, visitorId } from "@/lib/guards";
import { PicturesNotFound, movePictures, waitingPictures } from "@/lib/page-pictures";
import { pageResolver, revalidatePage } from "@/lib/page-saves";
import { withPlaceFacts } from "@/lib/place-facts";
import { MAX_COMMENT_LENGTH, MAX_DOC_LENGTH, SlugTakenError, StaleEditError, editingAvailable, saveRevision } from "@/lib/revisions";
import type { PageKind } from "@/lib/content/types";

type Body = { anonymous?: boolean; kind?: unknown; title?: unknown; doc?: unknown; comment?: unknown; preview?: unknown; website?: unknown };

export async function POST(request: NextRequest) {
  const refused = sameOrigin(request);
  if (refused) return refused;
  const body = await readJson<Body>(request, MAX_DOC_LENGTH);
  if (!body) return fail(413, "Siden er for stor, eller forespørselen er ugyldig.");
  if (typeof body.website === "string" && body.website !== "") return fail(400, "Ugyldig forespørsel.");

  const kind = body.kind as PageKind;
  if (!NEW_KINDS.includes(kind)) return fail(400, "Velg hva slags side det er.");
  if (typeof body.title !== "string") return fail(400, "Skriv et navn.");
  const problem = titleProblem(body.title);
  if (problem) return fail(400, problem);
  const title = cleanTitle(body.title);
  const slug = slugForTitle(title);

  const address = clientAddress(request);
  const preview = body.preview === true;
  if (rateLimited(preview ? "preview" : "create", address, preview ? 60 : 5, preview ? 10 * 60 * 1000 : 60 * 60 * 1000)) {
    return fail(429, preview ? "For mange forhåndsvisninger på kort tid. Vent litt." : "Du har laget mange sider på kort tid. Prøv igjen senere.");
  }

  const existing = await findLiveSlug(title);
  if (existing && !preview) return fail(409, `Det finnes allerede en side som heter «${title}».`, { slug: existing });

  const voter = visitorId(request);
  let doc;
  try {
    const uploads = await waitingPictures(voter, uploadIdsIn(body.doc));
    doc = validateDoc(body.doc, { base: newDoc(kind, title), resolvePage: await pageResolver(body.doc), mediaPaths: getMediaPaths(), uploads, archivePicture: getArchivePicture });
  } catch (error) {
    if (error instanceof InvalidDoc) return fail(400, error.message);
    throw error;
  }
  if (preview) return NextResponse.json({ detail: buildFromDoc(slug, doc, new Date().toISOString()).detail });

  if (NEEDS_POSITION.has(kind) && (doc.fields.lat === null || doc.fields.lon === null)) return fail(400, "Sett posisjonen i kartet, så stedet kommer med på kartet.");
  if (!editingAvailable) return fail(503, "Lagring er ikke satt opp på denne serveren.");

  const comment = typeof body.comment === "string" && body.comment.trim() ? body.comment.trim().slice(0, MAX_COMMENT_LENGTH) : null;
  try {
    if (voter) await movePictures(slug, voter, uploadsInDoc(doc));
    await saveRevision({ slug, doc, comment, author: body.anonymous === true ? undefined : (await currentAccount(request))?.id, parentId: null, create: true, prepare: withPlaceFacts(null) });
    revalidatePage(slug);
    return NextResponse.json({ slug });
  } catch (error) {
    if (error instanceof SlugTakenError || error instanceof StaleEditError) return fail(409, `Det finnes allerede en side som heter «${title}».`, { slug });
    if (error instanceof PicturesNotFound) return fail(400, error.message);
    console.error("Creating page failed", slug, error);
    return fail(500, "Kunne ikke lagre. Prøv igjen om litt.");
  }
}
