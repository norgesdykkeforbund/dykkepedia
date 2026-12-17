/**
 * For the owner: the newest feedback, and marking one handled or not.
 * Requires an administrator session.
 *
 *   GET  /api/moderering/tilbakemelding                  → { feedback }
 *   POST /api/moderering/tilbakemelding { id, handled }  → { ok }
 */
import { NextResponse, type NextRequest } from "next/server";
import { recentFeedback, setFeedbackHandled } from "@/lib/feedback";
import { fail, readJson, sameOrigin } from "@/lib/guards";
import { moderatorRefusal } from "@/lib/moderation";

export async function GET(request: NextRequest) {
  const refused = await moderatorRefusal(request);
  if (refused) return refused;
  return NextResponse.json({ feedback: await recentFeedback() }, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(request: NextRequest) {
  const refused = sameOrigin(request) ?? await moderatorRefusal(request);
  if (refused) return refused;
  const body = await readJson<{ id?: unknown; handled?: unknown }>(request, 1000);
  const id = Number(body?.id);
  if (!Number.isInteger(id) || typeof body?.handled !== "boolean") return fail(400, "Ugyldig forespørsel.");
  return (await setFeedbackHandled(id, body.handled)) ? NextResponse.json({ ok: true }) : fail(404, "Fant ikke tilbakemeldingen.");
}
