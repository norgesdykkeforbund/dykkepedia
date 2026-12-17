// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

// Supply the verifier's result, leaving challenges, cookies and the
// registration transaction on the real server path and a private test DB.
vi.mock("@simplewebauthn/server", async importOriginal => ({
  ...await importOriginal<typeof import("@simplewebauthn/server")>(),
  verifyRegistrationResponse: async ({ response }: { response: { id: string } }) => ({
    verified: response.id !== "invalid",
    registrationInfo: { credential: { id: response.id, counter: 0, publicKey: new Uint8Array([1]) } },
  }),
}));
process.env.EDITS_DATABASE_URL = "file:" + join(mkdtempSync(join(tmpdir(), "dk-invitation-")), "test.sqlite");

it("spends one invitation only once across overlapping signups, after verification", async () => {
  const { begin, issueToken, finish } = await import("@/lib/accounts/passkeys");
  const { flowCookie, sessionCookie, session } = await import("@/lib/accounts/session");
  const { db } = await import("@/lib/db");
  const origin = "http://localhost:3333";
  const invite = await issueToken("invite", {}, 60);
  async function start(name: string) {
    const result = await begin("register", null, name, "localhost", invite);
    expect(result.status).toBe(200);
    const cookie = flowCookie + "=" + result.cookies.get(flowCookie)!.value;
    return (id: string) => finish(new NextRequest(origin + "/api/konto", { headers: { cookie } }), null,
      { id } as Parameters<typeof finish>[2], origin);
  }
  const [bad, first, second] = await Promise.all([start("Første"), start("Andre"), start("Tredje")]);
  expect((await bad("invalid")).status).toBe(400);
  const result = await first("key-1");
  expect(result.status).toBe(200);
  expect(await session(result.cookies.get(sessionCookie)?.value)).toMatchObject({ name: "Andre", admin: false });
  expect((await second("key-2")).status).toBe(403);
  const client = await db();
  for (const table of ["accounts", "sessions", "credentials"]) {
    expect((await client.execute("select count(*) as n from " + table)).rows[0].n).toBe(1);
  }
});
