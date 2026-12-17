import { accountsEnabled } from "@/lib/accounts/enabled";
import { NextResponse, type NextRequest } from "next/server";
import { currentAccount } from "@/lib/accounts/session";
import { db } from "@/lib/db";
import { fail, readJson, sameOrigin } from "@/lib/guards";
import { canModerate, moderatorRefusal } from "@/lib/moderation";
import { revalidatePath } from "next/cache";
import { wikiHref } from "@/lib/wiki-namespaces";

export async function GET(request: NextRequest) {
  if (!accountsEnabled) return new NextResponse(null, { status: 404 });
  const denied = await moderatorRefusal(request);
  if (denied) return denied;
  const claims = await (
    await db()
  ).execute(`select c.id,c.slug,c.status,c.evidence,a.name from profile_claims c join accounts a on a.id=c.account
    where status in ('pending','approved') order by c.created desc`);
  return NextResponse.json({ claims: claims.rows }, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(request: NextRequest) {
  if (!accountsEnabled) return new NextResponse(null, { status: 404 });
  const reviewer = await currentAccount(request);
  if (sameOrigin(request) || !canModerate(reviewer, request.headers)) return fail(403, "Krever administratortilgang.");
  const body = await readJson<{ id: string; status: string }>(request, 1000);
  if (!body || typeof body.id !== "string" || !["approved", "rejected", "revoked"].includes(body.status)) return fail(400, "Ugyldig valg.");
  const revoke = body.status === "revoked";
  try {
    const result = await (
      await db()
    ).execute({
      sql: `update profile_claims set status=?, ${revoke ? "revoked_by=?, revoked=?" : "reviewer=?, reviewed=?"}
            where id=? and account is not ? and status=? returning slug,account`,
      args: [body.status, reviewer?.id ?? null, Date.now(), body.id, reviewer?.id ?? null, revoke ? "approved" : "pending"],
    });
    const claim = result.rows[0];
    if (!claim) return fail(409, "Søknaden er behandlet eller tilhører deg selv.");
    revalidatePath(wikiHref(String(claim.slug)));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (String(e).includes("UNIQUE")) return fail(409, "Profilen er allerede tilknyttet en konto.");
    throw e;
  }
}
