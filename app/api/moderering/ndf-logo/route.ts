import { NextResponse, type NextRequest } from "next/server";
import { accountsEnabled } from "@/lib/accounts/enabled";
import { aboutPage } from "@/lib/content/about";
import { fail, readJson, sameOrigin } from "@/lib/guards";
import { moderatorRefusal } from "@/lib/moderation";
import { defaultLogoPosition, isLogoPosition } from "@/lib/ndf-logo";
import { revalidatePage } from "@/lib/page-saves";
import { latestRevision, saveRevision, StaleEditError } from "@/lib/revisions";
import { ABOUT_SLUG } from "@/lib/wiki-namespaces";

// On the accounts-off preview the moderation key may only move this logo.
// Once accounts are enabled, use the regular admin-only project editor.
export async function POST(request: NextRequest) {
  if (accountsEnabled) return new NextResponse(null, { status: 404 });
  const refused = sameOrigin(request) ?? await moderatorRefusal(request);
  if (refused) return refused;
  const body = await readJson<{ position?: unknown; parent?: unknown }>(request, 500);
  if (!isLogoPosition(body?.position)) return fail(400, "Ugyldig plassering av NDF-logoen.");
  const current = await latestRevision(ABOUT_SLUG);
  const parentId = current?.id ?? null;
  const conflict = () => fail(409, "Om er endret. Last siden på nytt.");
  if (body.parent !== parentId) return conflict();
  const base = current?.doc ?? aboutPage.doc;
  if ((base.fields.ndfLogo ?? defaultLogoPosition) === body.position) return NextResponse.json({ id: parentId });
  try {
    const { id } = await saveRevision({
      slug: ABOUT_SLUG, parentId, comment: "Flyttet NDF-logoen",
      doc: { ...base, fields: { ...base.fields, ndfLogo: body.position } },
    });
    revalidatePage(ABOUT_SLUG);
    return NextResponse.json({ id });
  } catch (error) {
    if (error instanceof StaleEditError) return conflict();
    throw error;
  }
}
