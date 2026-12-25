// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { beforeAll, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
process.env.EDITS_DATABASE_URL = "file:" + join(mkdtempSync(join(tmpdir(), "dk-accounts-")), "test.sqlite");
let accounts: typeof import("@/app/api/konto/route");
let claims: typeof import("@/app/api/moderering/krav/route");
let tokens: typeof import("@/lib/accounts/passkeys");
let member: string, admin: string, other: string;
beforeAll(async () => {
  accounts = await import("@/app/api/konto/route");
  claims = await import("@/app/api/moderering/krav/route");
  tokens = await import("@/lib/accounts/passkeys");
  const { testSession } = await import("./support/session");
  member = await testSession("member");
  admin = await testSession("admin");
  other = await testSession("member");
});

function request(cookie = "", body?: object, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost:3333/api/konto", {
    method: body ? "POST" : "GET",
    headers: { cookie, host: "localhost:3333", origin: "http://localhost:3333", ...headers },
    body: body && JSON.stringify(body),
  });
}

it("does not accept the former moderation token or a member session", async () => {
  for (const route of [claims, await import("@/app/api/moderering/route"), await import("@/app/api/moderering/tilbakemelding/route")]) {
    expect((await route.GET(request("", undefined, { "x-moderation-token": "test-token-0123456789" }))).status).toBe(401);
    expect((await route.GET(request(member))).status).toBe(403);
    expect((await route.GET(request(admin))).status).toBe(200);
  }
});

it("checks origin and country, allowing existing users to log in abroad", async () => {
  expect((await accounts.POST(request("", { action: "login" }, { origin: "https://other.test" }))).status).toBe(403);
  const abroad = { "x-vercel-ip-country": "DE" };
  expect((await accounts.POST(request("", { action: "register", value: "Dykker" }, abroad))).status).toBe(403);
  expect((await accounts.POST(request("", { action: "login" }, abroad))).status).toBe(200);
});

it("rejects expired, wrong-purpose and replayed codes", async () => {
  const value = await tokens.issueToken("email", { test: true }, 30);
  expect(await tokens.consume("recovery", value)).toBeNull();
  expect(await tokens.consume("email", value)).toEqual({ test: true });
  expect(await tokens.consume("email", value)).toBeNull();
  expect(await tokens.consume("flow", await tokens.issueToken("flow", {}, -1))).toBeNull();
});

it("requires an unexpired invitation to begin signup and preserves the invitation until completion", async () => {
  const start = async (invitation?: string) => accounts.POST(request("", { action: "register", value: "Dykker", invitation }));
  expect((await start()).status).toBe(403);
  expect((await start("invalid")).status).toBe(403);
  expect((await start(await tokens.issueToken("email", {}, 60))).status).toBe(403);
  expect((await start(await tokens.issueToken("invite", {}, -1))).status).toBe(403);
  const invitation = await tokens.issueToken("invite", {}, 60);
  const response = await start(invitation);
  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain(invitation);
  expect((await start(invitation)).status).toBe(200);
  expect(await tokens.consume("invite", invitation)).toEqual({});
  expect((await start(invitation)).status).toBe(403);
});

it("queues an invitation request privately without granting access or claiming the profile", async () => {
  const data = { action: "request-invite", value: "former@example.invalid", profile: "henningS" };
  expect((await accounts.POST(request("", { ...data, profile: "Unknown-person-999" }))).status).toBe(404);
  expect((await accounts.POST(request("", { ...data, value: "" }))).status).toBe(400);
  expect((await accounts.POST(request("", data, { "x-vercel-ip-country": "DE" }))).status).toBe(403);
  expect((await accounts.POST(request(member, data))).status).toBe(409);
  expect(await (await accounts.POST(request("", data))).json()).toEqual({ ok: true });
  const inbox = await import("@/app/api/moderering/tilbakemelding/route");
  expect((await inbox.GET(request())).status).toBe(401);
  expect((await (await inbox.GET(request(admin))).json()).feedback).toMatchObject([
    { email: data.value, page: "/wiki/Bruker:HenningS", handled: false },
  ]);
  expect((await (await claims.GET(request(admin))).json()).claims).toEqual([]);
  const { db } = await import("@/lib/db");
  expect((await (await db()).execute("select 1 from account_tokens where purpose='invite'")).rows).toEqual([]);
});

it("reserves historical names and requires another admin to link a profile", async () => {
  const apply = { action: "claim", value: "HenningS", evidence: "Synthetic private evidence" };
  expect((await accounts.POST(request("", { action: "register", value: "hEnnings", invitation: await tokens.issueToken("invite", {}, 60) }))).status).toBe(409);
  for (const cookie of [member, other, admin]) expect((await accounts.POST(request(cookie, apply))).status).toBe(200);
  const id = async (cookie: string) => (await (await accounts.GET(request(cookie))).json()).claim.id;
  const first = await id(member),
    second = await id(other);
  const decide = async (cookie: string, id: string, status = "approved") => (await claims.POST(request(cookie, { id, status }))).status;
  expect(await decide(member, first)).toBe(403);
  expect(await decide(admin, await id(admin))).toBe(409);
  expect(await decide(admin, first)).toBe(200);
  expect(await decide(admin, second)).toBe(409);
  expect(await decide(admin, first, "revoked")).toBe(200);
  expect(await decide(admin, second, "rejected")).toBe(200);
  expect(await decide(admin, second)).toBe(409);
});

it("binds verification to the correct account and invalidates a recovery code on email removal", async () => {
  const user = (await (await accounts.GET(request(member))).json()).user;
  const proof = { id: user.id, generation: 0, email: "test@example.invalid" };
  const check = async (cookie: string) => accounts.POST(request(cookie, { action: "verify", value: await tokens.issueToken("email", proof, 30) }));
  expect((await check(other)).status).toBe(400);
  expect((await check(member)).status).toBe(200);
  const token = await tokens.issueToken("recovery", { ...proof, generation: 1 }, 30);
  expect((await accounts.POST(request(member, { action: "remove-email" }))).status).toBe(200);
  expect((await accounts.POST(request("", { action: "recover", value: token }))).status).toBe(400);
  expect((await accounts.POST(request(admin, { action: "email", value: proof.email }))).status).toBe(403);
});

it("does not let a member revoke the active key, and invalidates the cookie on logout", async () => {
  const key = (await (await accounts.GET(request(member))).json()).keys[0];
  expect((await accounts.POST(request(member, { action: "revoke", value: key.id }))).ok).toBe(false);
  expect((await accounts.POST(request(member, { action: "logout" }))).ok).toBe(true);
  expect(await (await accounts.GET(request(member))).json()).toEqual({ user: null });
});

it("attributes signed revisions from the session and respects anonymous saves", async () => {
  const pages = await import("@/app/api/pages/[slug]/route");
  const { pageVersions, recentChanges } = await import("@/lib/history");
  const slug = "Spring";
  const user = (await (await accounts.GET(request(other))).json()).user;
  for (const [cookie, anonymous] of [
    [other, false],
    [other, true],
    ["", false],
  ] as const) {
    const response = await pages.POST(request(cookie, { restore: "import", anonymous, author: "Forged" }), { params: Promise.resolve({ slug }) });
    expect(response.status).toBe(200);
  }
  const versions = await pageVersions(slug, { imported: true, saved: true });
  expect((await recentChanges(1, 10)).changes.some((change) => change.by?.name === user.name)).toBe(true);
  expect(versions.slice(0, 3).map((row) => row.by?.name ?? null)).toEqual([null, null, user.name]);
});

it("requires a moderator session even on local development hosts", async () => {
  try {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", undefined);
    expect((await claims.GET(request())).status).toBe(401);
    expect((await claims.GET(request(other))).status).toBe(403);
    for (const header of ["host", "x-forwarded-host"]) {
      expect((await claims.GET(request("", undefined, { [header]: "dykkepedia.com" }))).status).toBe(401);
    }
    expect((await claims.POST(request("", { id: "missing", status: "approved" }, { origin: "https://other.test" }))).status).toBe(403);
    expect((await claims.POST(request("", { id: "missing", status: "approved" }))).status).toBe(403);
    vi.stubEnv("VERCEL", "1");
    expect((await claims.GET(request())).status).toBe(401);
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("NODE_ENV", "production");
    expect((await claims.GET(request())).status).toBe(401);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("limits summaries to an admin's own mailbox and preserves pending items on frequency changes", async () => {
  const { db } = await import("@/lib/db");
  const { session } = await import("@/lib/accounts/session");
  const cookie = await (await import("./support/session")).testSession("admin");
  const id = (await session(cookie.split("=")[1]))!.id;
  const set = async (cookie: string, value: string) => (await accounts.POST(request(cookie, { action: "digest", value }))).status;
  const client = await db();
  const cursor = async () => (await client.execute({ sql: "select digest_since from accounts where id=?", args: [id] })).rows[0].digest_since;
  expect(await set("", "weekly")).toBe(401);
  expect(await set(other, "weekly")).toBe(403);
  expect(await set(cookie, "weekly")).toBe(409);
  await client.execute({ sql: "update accounts set email=? where id=?", args: ["digest@example.invalid", id] });
  expect((await (await accounts.GET(request(cookie))).json()).digest).toBe("off");
  expect(await set(cookie, "hourly")).toBe(400);
  expect(await set(cookie, "weekly")).toBe(200);
  expect((await (await accounts.GET(request(cookie))).json()).digest).toBe("weekly");
  const since = await cursor();
  expect(since).toBeTruthy();
  expect(await set(cookie, "daily")).toBe(200);
  expect(await cursor()).toBe(since);
  expect((await accounts.POST(request(cookie, { action: "digest", value: "off" }, { "x-vercel-ip-country": "DE" }))).status).toBe(200);
  expect(await cursor()).toBeNull();
});
