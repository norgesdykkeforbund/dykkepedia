// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, expect, it, vi } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "dk-local-moderator-"));
vi.stubEnv("EDITS_DATABASE_URL", "file:" + join(dir, "test.sqlite"));
vi.stubEnv("DK_LOCAL_MODERATOR", "1");
vi.stubEnv("NODE_ENV", "development");
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

function request(action?: string, cookie = "", extra = {}) {
  return new NextRequest("http://localhost:3188/api/konto", {
    method: action ? "POST" : "GET",
    headers: { host: "localhost:3188", origin: "http://localhost:3188", cookie, ...extra },
    body: action ? JSON.stringify({ action }) : undefined,
  });
}

it("signs in only on a loopback development server and never takes over an account", async () => {
  const { GET, POST } = await import("@/app/api/konto/route");
  const { moderatorRefusal } = await import("@/lib/moderation");
  expect((await moderatorRefusal(request()))?.status).toBe(401);
  expect((await (await GET(request())).json()).localLogin).toBe(true);
  for (const headers of [{ host: "example.org" }, { "x-forwarded-host": "example.org" },
    { "x-forwarded-for": "192.0.2.1" }, { origin: "http://localhost:3001" }]) {
    expect((await POST(request("local-login", "", headers))).status).toBe(403);
  }
  vi.stubEnv("DK_LOCAL_MODERATOR", "0");
  expect((await POST(request("local-login"))).status).toBe(403);
  vi.stubEnv("DK_LOCAL_MODERATOR", "1");
  vi.stubEnv("NODE_ENV", "production");
  expect((await POST(request("local-login"))).status).toBe(403);
  vi.stubEnv("NODE_ENV", "development");
  const response = await POST(request("local-login"));
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  expect(await moderatorRefusal(request(undefined, cookie))).toBeNull();
  expect((await POST(request("logout", cookie))).status).toBe(200);
  expect((await moderatorRefusal(request(undefined, cookie)))?.status).toBe(401);
  expect((await POST(request("local-login"))).status).toBe(200);
  const { testSession } = await import("./support/session");
  await testSession("member");
  expect((await POST(request("local-login"))).status).toBe(403);
  expect((await (await GET(request())).json()).localLogin).toBeUndefined();
});
