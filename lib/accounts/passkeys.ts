import { randomUUID } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { NextResponse, type NextRequest } from "next/server";
import { changesAllowed } from "@/lib/country";
import { db } from "@/lib/db";
import { fail } from "@/lib/guards";
import { type Enrollment, enrollmentRole, reservedLegacyName } from "./legacy";
import { availableName, nameKey } from "./names";
import { type Account, cookieOptions, flowCookie, hash, lifetime, secret, sessionCookie } from "./session";

type Purpose = "register" | "login" | "add" | "recover" | "reclaim";
type Flow = { enrollment?: Enrollment; inviteDigest?: string; rpID: string; purpose: Purpose; challenge: string; id: string; name: string; generation: number };
const invalid = () => fail(400, "Forespørselen er utløpt eller ugyldig. Prøv igjen.");

export async function issueToken(purpose: string, payload: object, seconds: number) {
  const token = secret();
  const client = await db();
  await client.batch(
    [
      { sql: "delete from account_tokens where expires<=?", args: [Date.now()] },
      { sql: "delete from sessions where expires<=?", args: [Date.now()] },
      { sql: "insert into account_tokens values(?,?,?,?)", args: [hash(token), purpose, JSON.stringify(payload), Date.now() + seconds * 1000] },
    ],
    "write"
  );
  return token;
}

// RETURNING consumes a challenge atomically even across server instances.
export async function consume<T>(purpose: string, token: string): Promise<T | null> {
  if (!token) return null;
  const row = (
    await (
      await db()
    ).execute({
      sql: "delete from account_tokens where digest=? and purpose=? and expires>? returning payload",
      args: [hash(token), purpose, Date.now()],
    })
  ).rows[0];
  return row ? JSON.parse(String(row.payload)) : null;
}

export async function begin(purpose: Purpose, account: Account | null, input: string, rpID: string, invitation = "") {
  const client = await db();
  let id: string = randomUUID(),
    name = "",
    generation = 0;
  let inviteDigest: string | undefined;
  let enrollment: Enrollment | undefined;
  if (purpose === "reclaim") {
    if (account) return invalid();
    const proof = await consume<Enrollment>("reclaim", input);
    if (!proof || !enrollmentRole(proof)) return invalid();
    enrollment = proof;
    name = proof.name;
  } else if (purpose === "register") {
    inviteDigest = hash(invitation);
    if (!invitation || !(await client.execute({
      sql: "select 1 from account_tokens where digest=? and purpose='invite' and expires>?",
      args: [inviteDigest, Date.now()],
    })).rows.length) return fail(403, "Invitasjonskoden er ugyldig eller utløpt.");
    name = availableName(input) ?? "";
    if (!name || reservedLegacyName(name) || (await client.execute({ sql: "select 1 from accounts where name_key=?", args: [nameKey(name)] })).rows.length) {
      return fail(409, "Velg et annet brukernavn. Tidligere brukernavn er reservert.");
    }
  } else if (purpose === "add") {
    if (!account || Date.now() - account.created > 600_000) return fail(403, "Logg inn på nytt først.");
    ({ id, name, generation } = account);
  } else if (purpose === "recover") {
    const proof = await consume<{ id: string; generation: number }>("recovery", input);
    if (!proof) return invalid();
    const row = (
      await client.execute({ sql: "select name from accounts where id=? and generation=? and role='member'", args: [proof.id, proof.generation] })
    ).rows[0];
    if (!row) return invalid();
    ({ id, generation } = proof);
    name = String(row.name);
  }
  const options =
    purpose === "login"
      ? await generateAuthenticationOptions({ rpID, userVerification: "required" })
      : await generateRegistrationOptions({
          rpName: "Dykkepedia",
          rpID,
          userID: new TextEncoder().encode(id),
          userName: name,
          authenticatorSelection: { residentKey: "required", userVerification: "required" },
          excludeCredentials:
            purpose === "add"
              ? (await client.execute({ sql: "select id from credentials where account=? and revoked is null", args: [id] })).rows.map((r) => ({
                  id: String(r.id),
                }))
              : [],
        });
  const token = await issueToken("flow", { rpID, purpose, inviteDigest, enrollment, challenge: options.challenge, id, name, generation }, 300);
  const response = NextResponse.json({ options });
  response.cookies.set(flowCookie, token, { ...cookieOptions, maxAge: 300 });
  return response;
}

export async function finish(
  request: NextRequest,
  account: Account | null,
  response: RegistrationResponseJSON | AuthenticationResponseJSON,
  origin: string
) {
  const flow = await consume<Flow>("flow", request.cookies.get(flowCookie)?.value ?? "");
  if (!flow || flow.rpID !== new URL(origin).hostname || !response || typeof response.id !== "string") return invalid();
  const client = await db();
  if (flow.purpose !== "login" && !changesAllowed(request)) return fail(403, "Dykkepedia kan bare endres fra Norge.");
  const expected = {
    expectedChallenge: flow.challenge,
    expectedOrigin: origin,
    expectedRPID: new URL(origin).hostname,
    requireUserVerification: true,
  };
  let owner = flow.id;
  let key: string | undefined;
  let counter: number;
  let previous = 0;
  try {
    if (flow.purpose === "login") {
      const row = (await client.execute({ sql: "select * from credentials where id=? and revoked is null", args: [response.id] })).rows[0];
      if (!row) return invalid();
      owner = String(row.account);
      const assertion = response as AuthenticationResponseJSON;
      if (assertion.response.userHandle !== Buffer.from(owner).toString("base64url")) return invalid();
      previous = Number(row.counter);
      const result = await verifyAuthenticationResponse({
        ...expected,
        response: assertion,
        credential: { id: response.id, publicKey: new Uint8Array(Buffer.from(String(row.public_key), "base64url")), counter: previous },
      });
      if (!result.verified) return invalid();
      counter = result.authenticationInfo.newCounter;
    } else {
      const result = await verifyRegistrationResponse({ ...expected, response: response as RegistrationResponseJSON });
      if (!result.verified || result.registrationInfo.credential.id !== response.id) return invalid();
      key = Buffer.from(result.registrationInfo.credential.publicKey).toString("base64url");
      counter = result.registrationInfo.credential.counter;
    }
  } catch {
    return invalid();
  }

  const now = Date.now();
  const token = secret();
  const refused = await client.write(async tx => {
    if (flow.purpose === "login") {
      const changed = await tx.execute({
        sql: "update credentials set counter=? where id=? and counter=? and revoked is null",
        args: [counter, response.id, previous],
      });
      if (!changed.rowsAffected) return invalid();
    } else {
      if (flow.purpose === "reclaim") {
        const proof = flow.enrollment;
        if (account || !proof || flow.name !== proof.name) return invalid();
        const role = enrollmentRole(proof);
        if (!role || (proof.legacyId === null && (!availableName(proof.name) || reservedLegacyName(proof.name)))) return invalid();
        await tx.execute({
          sql: "insert into accounts(id,name,name_key,email,role,created) values(?,?,?,?,?,?)",
          args: [owner, flow.name, nameKey(flow.name), proof.email, role, now],
        });
      } else if (flow.purpose === "register") {
        // Bind the code to the server-side challenge. Only a committed signup
        // spends it, even when two browsers start with the same invitation.
        if (!flow.inviteDigest) return invalid();
        const invite = await tx.execute({
          sql: "delete from account_tokens where digest=? and purpose='invite' and expires>?",
          args: [flow.inviteDigest, now],
        });
        if (!invite.rowsAffected) return fail(403, "Invitasjonskoden er ugyldig eller utløpt.");
        await tx.execute({
          sql: "insert into accounts(id,name,name_key,created) values(?,?,?,?)",
          args: [owner, flow.name, nameKey(flow.name), now],
        });
      } else if (flow.purpose === "recover") {
        const updated = await tx.execute({
          sql: "update accounts set generation=generation+1 where id=? and generation=? and role='member'",
          args: [owner, flow.generation],
        });
        if (!updated.rowsAffected) return invalid();
        await tx.execute({ sql: "update credentials set revoked=? where account=? and revoked is null", args: [now, owner] });
        await tx.execute({ sql: "update sessions set expires=0 where account=?", args: [owner] });
      } else if (
        account?.id !== owner ||
        account.generation !== flow.generation ||
        !(
          await tx.execute({
            sql: "select 1 from sessions s join accounts a on a.id=s.account join credentials c on c.id=s.credential where c.revoked is null and s.digest=? and s.expires>? and a.id=? and a.generation=?",
            args: [hash(request.cookies.get(sessionCookie)?.value ?? ""), now, owner, flow.generation],
          })
        ).rows.length
      )
        return invalid();
      await tx.execute({
        sql: "insert into credentials(id,account,public_key,counter,created) values(?,?,?,?,?)",
        args: [response.id, owner, key!, counter, now],
      });
    }
    await tx.execute({ sql: "update sessions set expires=0 where digest=?", args: [hash(request.cookies.get(sessionCookie)?.value ?? "")] });
    await tx.execute({ sql: "insert into sessions values(?,?,?,?,?)", args: [hash(token), owner, response.id, now, now + lifetime * 1000] });
    await tx.commit();
    return null;
  });
  if (refused) return refused;
  const result = NextResponse.json({ ok: true });
  result.cookies.set(sessionCookie, token, { ...cookieOptions, maxAge: lifetime });
  result.cookies.set(flowCookie, "", { ...cookieOptions, maxAge: 0 });
  return result;
}
