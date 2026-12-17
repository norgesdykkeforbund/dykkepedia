// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/accounts/enabled", () => ({ accountsEnabled: false }));
process.env.EDITS_DATABASE_URL = "file:" + join(mkdtempSync(join(tmpdir(), "dk-disabled-")), "test.sqlite");

it("keeps enrollment off, anonymous history working and the existing moderation check in place", async () => {
  const account = await import("@/app/api/konto/route");
  const claims = await import("@/app/api/moderering/krav/route");
  const moderation = await import("@/app/api/moderering/route");
  const { db } = await import("@/lib/db");
  const { recentChanges } = await import("@/lib/history");
  const url = "https://scuba-smoky.vercel.app/api/";
  for (const route of [account, claims]) {
    expect((await route.GET(new NextRequest(url))).status).toBe(404);
    expect((await route.POST(new NextRequest(url, { method: "POST" }))).status).toBe(404);
  }
  const key = crypto.randomUUID();
  vi.stubEnv("MODERATION_TOKEN", key);
  try {
    expect((await moderation.GET(new NextRequest(url))).status).toBe(401);
    expect((await moderation.GET(new NextRequest(url, { headers: { "x-moderation-token": key } }))).status).toBe(200);
    expect((await recentChanges(1, 10)).changes.length).toBeGreaterThan(0);
    expect((await (await db()).execute("select name from sqlite_master where name='accounts'")).rows).toHaveLength(0);
  } finally {
    vi.unstubAllEnvs();
  }
});
