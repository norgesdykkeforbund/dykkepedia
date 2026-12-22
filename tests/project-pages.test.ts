// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { beforeAll, expect, it, vi } from "vitest";
import { ABOUT_SLUG } from "@/lib/wiki-namespaces";
import { finishEditing, startEditing } from "@/lib/doc/edit-state";

const { auth } = vi.hoisted(() => ({ auth: { cookie: "" } }));
vi.mock("next/headers", () => ({ cookies: async () => new NextRequest("http://localhost", { headers: { cookie: auth.cookie } }).cookies }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
process.env.EDITS_DATABASE_URL = "file:" + join(mkdtempSync(join(tmpdir(), "dk-project-")), "test.sqlite");
let member: string, admin: string;
beforeAll(async () => {
  const { testSession } = await import("./support/session");
  member = await testSession("member");
  admin = await testSession("admin");
});

it.each([ABOUT_SLUG, "Dykkepedia:Om", "Dykkepedia:Dykkepedia_Team", "Dykkepedia:Nyhetsbrev_1", "Dykkepedia:Tillatelser"])("protects edits and restores of %s", async slug => {
  const { canEditPage } = await import("@/lib/accounts/page-access");
  const { getLivePage } = await import("@/lib/content/live");
  const { POST } = await import("@/app/api/pages/[slug]/route");
  const uploads = await import("@/app/api/pages/[slug]/sidebilder/route");
  const { pageVersions } = await import("@/lib/history");
  const params = { params: Promise.resolve({ slug }) };
  const request = (cookie: string, body: object) => new NextRequest("http://localhost:3333/api/pages/" + slug, {
    method: "POST", headers: { cookie, host: "localhost:3333", origin: "http://localhost:3333" }, body: JSON.stringify(body),
  });
  const post = (cookie: string, body: object) => POST(request(cookie, body), params);
  const original = await getLivePage(slug);
  if (!original || !("page" in original)) throw Error(slug);
  const { draft, initial } = startEditing(original.doc);
  if (slug === ABOUT_SLUG) draft.ndfLogo = "history";
  const doc = finishEditing(original.doc, draft, key => initial.get(key));
  doc.sections[0].blocks.push({ type: "paragraph", content: [{ t: "text", v: "Ny tekst" }] });
  const input = { doc, parent: null, anonymous: true };
  for (const cookie of ["", member]) {
    auth.cookie = cookie;
    expect(await canEditPage(slug)).toBe(false);
    expect(await canEditPage("Plura")).toBe(true);
    expect((await post(cookie, input)).status).toBe(403);
    expect((await post(cookie, { ...input, preview: true })).status).toBe(403);
    expect((await post(cookie, { restore: "import" })).status).toBe(403);
    expect((await uploads.POST(request(cookie, {}), params)).status).toBe(403);
  }
  auth.cookie = admin;
  expect(await canEditPage(slug)).toBe(true);
  const invalidLogo = { ...doc, fields: { ...doc.fields, ndfLogo: slug === ABOUT_SLUG ? "invalid" : "history" } };
  expect((await post(admin, { ...input, doc: invalidLogo })).status).toBe(400);
  const result = await post(admin, input);
  expect(result.status, await result.text()).toBe(200);
  expect((await post(admin, input)).status).toBe(409);
  const versions = await pageVersions(slug, { imported: true, saved: true });
  expect(versions[0].by).toBeTruthy();
  const current = await getLivePage(slug);
  expect(current && "page" in current && current.page.blocks).toContainEqual(doc.sections[0].blocks.at(-1));
  if (slug === ABOUT_SLUG && current && "page" in current) {
    const { diffDocs } = await import("@/lib/doc/diff");
    const { draft, initial } = startEditing(current.doc);
    expect(finishEditing(current.doc, draft, key => initial.get(key)).fields.ndfLogo).toBe("history");
    expect(diffDocs(original.doc, current.doc).fields).toContainEqual({
      key: "ndfLogo", label: "NDF-logo", before: "Under tittelen", after: "Etter historien",
    });
    const beta = await import("@/app/api/moderering/ndf-logo/route");
    expect((await beta.POST(request(admin, {}))).status).toBe(404);
  }
  expect((await post(admin, { restore: "import" })).status).toBe(200);
  const restored = await getLivePage(slug);
  expect(restored && "page" in restored && restored.doc).toEqual(original.doc);
});
