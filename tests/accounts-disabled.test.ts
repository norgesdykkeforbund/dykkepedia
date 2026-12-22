// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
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

it("allows the beta moderator to move only the Om logo, with stale saves rejected", async () => {
  const { POST } = await import("@/app/api/moderering/ndf-logo/route");
  const { ABOUT_SLUG } = await import("@/lib/wiki-namespaces");
  const { latestRevision } = await import("@/lib/revisions");
  const { aboutPage } = await import("@/lib/content/about");
  const key = crypto.randomUUID();
  vi.stubEnv("MODERATION_TOKEN", key);
  const post = (position: unknown, token = key, origin = "https://example.org") =>
    POST(new NextRequest("https://example.org/api/moderering/ndf-logo", {
      method: "POST", headers: { origin, host: "example.org", "x-moderation-token": token },
      body: JSON.stringify({ position, parent: null, doc: { title: "Changed" }, slug: "Spring" }),
    }));
  try {
    expect((await post("contact", "")).status).toBe(401);
    expect((await post("contact", key, "https://other.example")).status).toBe(403);
    expect((await post("constructor")).status).toBe(400);
    expect((await post("title")).status).toBe(200);
    expect(await latestRevision(ABOUT_SLUG)).toBeNull();
    expect((await post("contact")).status).toBe(200);
    expect((await post("history")).status).toBe(409);
    const base = aboutPage.doc;
    expect((await latestRevision(ABOUT_SLUG))?.doc).toEqual({ ...base, fields: { ...base.fields, ndfLogo: "contact" } });
  } finally {
    vi.unstubAllEnvs();
  }
});
