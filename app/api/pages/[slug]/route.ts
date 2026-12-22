/**
 * Save or preview a version of an existing page.
 *
 *   POST /api/pages/:slug  { doc, comment?, parent, preview? }  → { detail } | { id }
 *   POST /api/pages/:slug  { restore: id | "import" }            → { id }
 *
 * Only admins can edit project pages. Other pages are open to anyone; see lib/guards.ts for
 * what stops abuse. Every version is kept. The document is checked and
 * rebuilt by lib/doc/validate.ts before anything is stored or shown.
 */
import { isProjectSlug } from "@/lib/wiki-namespaces";
import { currentAccount } from "@/lib/accounts/session";
import { NextResponse, type NextRequest } from "next/server";
import { getArchivePicture, getImportedDoc } from "@/lib/content/load";
import { getLivePage, getMediaPaths } from "@/lib/content/live";
import { buildFromDoc } from "@/lib/doc/page-doc";
import { uploadIdsIn } from "@/lib/doc/uploads";
import { InvalidDoc, validateDoc } from "@/lib/doc/validate";
import { clientAddress, fail, rateLimited, readJson, sameOrigin, visitorId } from "@/lib/guards";
import { PicturesNotFound, usablePictures } from "@/lib/page-pictures";
import { pageResolver, revalidatePage } from "@/lib/page-saves";
import { withPlaceFacts } from "@/lib/place-facts";
import { MAX_COMMENT_LENGTH, MAX_DOC_LENGTH, StaleEditError, editingAvailable, revisionDoc, saveRevision } from "@/lib/revisions";

type Body = { anonymous?: boolean; doc?: unknown; comment?: unknown; parent?: unknown; preview?: unknown; restore?: unknown; website?: unknown };

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const refused = sameOrigin(request);
  if (refused) return refused;

  const live = await getLivePage((await params).slug);
  if (!live || "redirect" in live) return fail(404, "Siden finnes ikke.");
  const slug = live.page.slug;
  const account = await currentAccount(request);
  if (isProjectSlug(slug) && !account?.admin) return fail(403, "Krever administratortilgang.");

  const body = await readJson<Body>(request, MAX_DOC_LENGTH);
  if (!body) return fail(413, "Siden er for stor, eller forespørselen er ugyldig.");
  if (typeof body.website === "string" && body.website !== "") return fail(400, "Ugyldig forespørsel.");

  const address = clientAddress(request);
  // Uploaded pictures: this page's, not hidden, and saved before or uploaded by this visitor (lib/page-pictures.ts).
  const check = async (doc: unknown) =>
    validateDoc(doc, { slug, base: live.doc, resolvePage: await pageResolver(doc), mediaPaths: getMediaPaths(), uploads: await usablePictures(slug, visitorId(request), uploadIdsIn(doc)), archivePicture: getArchivePicture });

  if (body.preview === true) {
    if (rateLimited("preview", address, 60, 10 * 60 * 1000)) return fail(429, "For mange forhåndsvisninger på kort tid. Vent litt.");
    try {
      return NextResponse.json({ detail: buildFromDoc(slug, await check(body.doc), new Date().toISOString()).detail });
    } catch (error) {
      if (error instanceof InvalidDoc) return fail(400, error.message);
      throw error;
    }
  }

  if (!editingAvailable) return fail(503, "Lagring er ikke satt opp på denne serveren.");
  if (rateLimited("save", address, 20, 10 * 60 * 1000)) return fail(429, "For mange lagringer på kort tid. Prøv igjen om noen minutter.");

  let doc;
  let comment: string | null;
  let parent: number | null;
  try {
    if (body.restore !== undefined) {
      parent = live.revisionId;
      if (body.restore === "import") {
        doc = getImportedDoc(slug)?.doc ?? null;
        if (!doc) return fail(404, "Fant ikke den første versjonen.");
        comment = "Tilbake til den første versjonen";
      } else {
        const id = Number(body.restore);
        doc = Number.isInteger(id) ? await revisionDoc(slug, id) : null;
        if (!doc) return fail(404, "Fant ikke versjonen.");
        comment = `Tilbake til versjon ${id}`;
      }
    } else {
      parent = body.parent === null ? null : Number(body.parent);
      if (parent !== null && !Number.isInteger(parent)) return fail(400, "Ugyldig forespørsel.");
      // Someone saved since this edit began: say so before checking a document made from an older version.
      if (parent !== live.revisionId) return fail(409, new StaleEditError(live.revisionId).message, { latest: live.revisionId });
      doc = await check(body.doc);
      comment = typeof body.comment === "string" && body.comment.trim() ? body.comment.trim().slice(0, MAX_COMMENT_LENGTH) : null;
    }
  } catch (error) {
    if (error instanceof InvalidDoc) return fail(400, error.message);
    throw error;
  }

  try {
    const { id } = await saveRevision({ slug, doc, comment, author: body.anonymous === true && !isProjectSlug(slug) ? undefined : account?.id, parentId: parent, prepare: withPlaceFacts(live.entry) });
    revalidatePage(slug);
    return NextResponse.json({ id });
  } catch (error) {
    if (error instanceof StaleEditError) return fail(409, error.message, { latest: error.latestId });
    if (error instanceof PicturesNotFound) return fail(400, error.message);
    console.error("Saving page failed", slug, error);
    return fail(500, "Kunne ikke lagre. Prøv igjen om litt.");
  }
}
