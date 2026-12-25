import { localLogin, localLoginAvailable, localLifetime } from "@/lib/accounts/local-moderator";
import { accountsEnabled } from "@/lib/accounts/enabled";
import { randomUUID } from "node:crypto";
import { changesAllowed } from "@/lib/country";
import { after, NextResponse, type NextRequest } from "next/server";
import { currentAccount, localModerator, cookieOptions, hash, secure, sessionCookie } from "@/lib/accounts/session";
import { begin, consume, finish, issueToken } from "@/lib/accounts/passkeys";
import { checkTransfer, enrollmentRole, reservedLegacyName } from "@/lib/accounts/legacy";
import { availableName, nameKey } from "@/lib/accounts/names";
import { deliverCode } from "@/lib/accounts/mail";
import { db } from "@/lib/db";
import { getPerson } from "@/lib/content/archive";
import { resolveInNamespace } from "@/lib/content/namespaces";
import { addFeedback } from "@/lib/feedback";
import { wikiHref } from "@/lib/wiki-namespaces";
import { clientAddress, ensureVisitor, fail, rateLimited, readJson, rememberVisitor, sameOrigin } from "@/lib/guards";

const json = (data: object) => NextResponse.json(data, { headers: { "cache-control": "private, no-store" } });
const ok = () => json({ ok: true });

export async function GET(request: NextRequest) {
  if (!accountsEnabled) return new NextResponse(null, { status: 404 });
  const user = await currentAccount(request);
  if (request.nextUrl.searchParams.has("status")) return json({ signedIn: !!user, name: user?.name, admin: user?.admin });
  if (!user) return json({ user: null, localLogin: await localLoginAvailable(request) || undefined });
  if (user.id === localModerator) return json({ user: { id: user.id, name: user.name, admin: user.admin, email: null }, localModerator: true });
  const client = await db();
  const keys = await client.execute({
    sql: "select id,created from credentials where account=? and revoked is null order by created",
    args: [user.id],
  });
  const claim = (
    await client.execute({ sql: "select id,slug,status from profile_claims where account=? order by created desc limit 1", args: [user.id] })
  ).rows[0];
  return json({
    user: { id: user.id, name: user.name, email: user.email, admin: user.admin },
    digest: user.admin ? (await client.execute({
      sql: "select digest_frequency from accounts where id=?", args: [user.id],
    })).rows[0]?.digest_frequency ?? "off" : undefined,
    keys: keys.rows.map((row) => ({ ...row, current: user.credential === row.id })),
    claim,
  });
}

type Input = { profile?: unknown; invitation?: unknown; action?: string; value?: unknown; response?: Parameters<typeof finish>[2]; evidence?: unknown };

export async function POST(request: NextRequest) {
  if (!accountsEnabled) return new NextResponse(null, { status: 404 });
  const origin = request.headers.get("origin") ?? "";
  const allowed = secure
    ? origin === (process.env.ACCOUNT_ORIGIN ?? "https://dykkepedia.com") && origin.startsWith("https:")
    : /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (!allowed || sameOrigin(request)) return fail(403, "Ugyldig nettadresse.");
  const address = clientAddress(request);
  if (rateLimited("accounts", address, 60, 600_000)) return fail(429, "Vent litt før du prøver igjen.");
  const body = await readJson<Input>(request, 50_000);
  const action = body?.action;
  if (!changesAllowed(request) && !(action === "digest" && body?.value === "off") && action !== "login" && action !== "finish" && action !== "logout") {
    return fail(403, "Dykkepedia kan bare endres fra Norge.");
  }
  const value = typeof body?.value === "string" ? body.value.trim() : "";
  const user = await currentAccount(request);
  const client = await db();
  try {
    if (action === "local-login") {
      const token = !user && await localLogin(request);
      if (!token) return fail(403, "Lokal innlogging er ikke tilgjengelig.");
      const result = ok();
      result.cookies.set(sessionCookie, token, { ...cookieOptions, maxAge: localLifetime });
      return result;
    }
    if (action === "logout") {
      await client.execute({ sql: "update sessions set expires=0 where digest=?", args: [hash(request.cookies.get(sessionCookie)?.value ?? "")] });
      const result = ok();
      result.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
      return result;
    }
    if (user?.id === localModerator) return fail(403, "Logg ut av den lokale kontoen først.");
    if (action === "login" || action === "register" || action === "add" || action === "recover" || action === "reclaim") {
      const invitation = typeof body?.invitation === "string" ? body.invitation.trim() : "";
      return await begin(action, user, value, new URL(origin).hostname, invitation);
    }
    if (action === "finish" && body?.response) return await finish(request, user, body.response, origin);

    if (action === "request" || action === "email" || action === "request-invite" || action === "request-reclaim" || action === "request-admin") {
      const recovery = action === "request";
      if (action === "email" && (!user || user.admin || Date.now() - user.created > 600_000)) return fail(403, "Logg inn på nytt først.");
      const email = value.toLowerCase();
      if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return fail(400, "Ugyldig e-postadresse.");
      if (action === "request-invite") {
        if (user) return fail(409, "Du har allerede en konto.");
        const name = typeof body?.profile === "string" ? body.profile.trim() : "";
        const slug = name.length <= 100 && resolveInNamespace("Bruker:" + name);
        if (!slug || !getPerson(slug)) return fail(404, "Fant ikke den tidligere profilen.");
        if (rateLimited("feedback", address, 5, 600_000)) return fail(429, "Vent litt før du prøver igjen.");
        // The address is only a way to reply. It proves no historical ownership.
        const visitor = ensureVisitor(request);
        await addFeedback(visitor.id, {
          body: "Ønsker invitasjon for å søke om kobling til " + slug.replaceAll("_", " ") + ". Identiteten er ikke bekreftet.",
          page: wikiHref(slug),
          email,
        });
        return rememberVisitor(ok(), visitor);
      }
      if (rateLimited("mail", address, 6, 600_000) || rateLimited("recipient", hash(email), 3, 600_000)) return ok();
      if (action === "request-reclaim" || action === "request-admin") {
        if (user) return fail(409, "Du har allerede en konto.");
        const profile = typeof body?.profile === "string" ? body.profile.trim() : "";
        const evidence = typeof body?.evidence === "string" ? body.evidence.trim() : "";
        const sendEnrollment = async () => {
          const proof = action === "request-reclaim"
            ? await checkTransfer(profile, email, evidence)
            : { name: availableName(profile) ?? "", email, legacyId: null };
          if (!proof?.name || !enrollmentRole(proof)) return;
          if (proof.legacyId === null && reservedLegacyName(proof.name)) return;
          if ((await client.execute({ sql: "select 1 from accounts where name_key=? or email=?", args: [nameKey(proof.name), email] })).rows.length) return;
          const code = await issueToken("reclaim", proof, 900);
          await deliverCode(email, code, "reclaim");
        };
        if (secure) after(() => sendEnrollment().catch(() => console.error("Account enrollment delivery failed")));
        else await sendEnrollment();
        return ok();
      }
      async function send() {
        const account = recovery
          ? (await client.execute({ sql: "select id,generation from accounts where email=? and role='member'", args: [email] })).rows[0]
          : user;
        if (!account) return;
        const payload = { id: account.id, generation: account.generation, ...(recovery ? {} : { email }) };
        const code = await issueToken(recovery ? "recovery" : "email", payload, 900);
        await deliverCode(email, code, recovery);
      }
      if (recovery && secure) {
        // Keep the SMTP round trip and account lookup out of the public response.
        after(() => send().catch(() => console.error("Account recovery delivery failed")));
      } else await send();
      return ok();
    }

    if (!user) return fail(401, "Logg inn først.");
    if (action === "digest") {
      if (!user.admin) return fail(403, "Krever administratortilgang.");
      if (!["off", "daily", "weekly"].includes(value)) return fail(400, "Velg hvor ofte du vil ha e-post.");
      const frequency = value === "off" ? null : value;
      const result = await client.execute({
        sql: `update accounts set digest_frequency=?,
                digest_since=case when ? is null then null else coalesce(digest_since, ?) end
              where id=? and role='admin' and generation=? and (? is null or length(email)>0)`,
        args: [frequency, frequency, Date.now(), user.id, user.generation, frequency],
      });
      return result.rowsAffected ? ok() : fail(409, "Kontroller e-postadressen og logg inn på nytt.");
    }
    if (action === "claim") {
      const slug = resolveInNamespace("Bruker:" + value);
      if (!slug || !getPerson(slug)) return fail(404, "Fant ikke brukeren.");
      const evidence = typeof body?.evidence === "string" ? body.evidence.trim() : "";
      if (evidence.length < 10 || evidence.length > 1000) return fail(400, "Beskriv tilknytningen din med 10–1000 tegn.");
      if (rateLimited("claim", user.id, 3, 3600_000)) return fail(429, "Vent litt før du søker på nytt.");
      const result = await client.execute({
        sql: `insert into profile_claims(id,account,slug,evidence,created) select ?,?,?,?,?
          where not exists(select 1 from profile_claims where slug=? and status='approved')`,
        args: [randomUUID(), user.id, slug, evidence, Date.now(), slug],
      });
      return result.rowsAffected ? ok() : fail(409, "Profilen er allerede tilknyttet en konto.");
    }
    if (Date.now() - user.created > 600_000) return fail(403, "Logg inn på nytt først.");
    if (action === "verify" || action === "remove-email") {
      if (user.admin) return fail(403, "Administratorer bruker bare passnøkler.");
      const proof = action === "verify" ? await consume<{ id: string; generation: number; email: string }>("email", value) : null;
      if (action === "verify" && (proof?.id !== user.id || proof.generation !== user.generation)) return fail(400, "Koden er ugyldig eller utløpt.");
      const result = await client.execute({
        sql: "update accounts set email=?, generation=generation+1 where id=? and generation=? and role='member'",
        args: [proof?.email ?? null, user.id, user.generation],
      });
      return result.rowsAffected ? ok() : fail(409, "Logg inn på nytt.");
    }
    if (action === "revoke" && value !== user.credential) {
      const updated = await client.execute({
        sql: `update credentials set revoked=? where id=? and account=? and revoked is null
          and exists(select 1 from credentials where id=? and account=? and revoked is null)`,
        args: [Date.now(), value, user.id, user.credential, user.id],
      });
      return updated.rowsAffected ? ok() : fail(409, "Kunne ikke fjerne passnøkkelen.");
    }
    return fail(400, "Ugyldig forespørsel.");
  } catch (error) {
    if (String(error).includes("UNIQUE")) return fail(409, "Allerede registrert.");
    return fail(503, "Kunne ikke fullføre. Prøv igjen senere.");
  }
}
