// @vitest-environment node
/**
 * Pictures uploaded into a page in the editor, end to end against a
 * throwaway database: upload, serving to the uploader only until saved,
 * saving (rebuilt from the stored picture, never from the browser), the
 * refusals, galleries, hiding in /moderering, and the sweep.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Block, ImageRef } from "@/lib/doc/model";
import type { PageDoc } from "@/lib/doc/page-doc";
import { uploadsInDoc } from "@/lib/doc/uploads";
import { getMediaIndex } from "@/lib/content/load";
import { parseExif, rebuildExif } from "@/lib/upload/exif";
import { exifBlock, readJpeg, writeJpeg } from "@/lib/upload/jpeg";

// Rebuilding cached pages needs Next's request scope; here there is none.
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dk-page-pictures-"));
process.env.EDITS_DATABASE_URL = `file:${dir}/edits.sqlite`;
let adminCookie: string;

const ORIGIN = "http://localhost:3333";
const SLUG = "Kongstind";
const OTHER = "Alverstraumen";

let pictures: typeof import("@/app/api/pages/[slug]/sidebilder/route");
let create: typeof import("@/app/api/pages/route");
let serve: typeof import("@/app/bilder/side/[id]/[file]/route");
let pages: typeof import("@/app/api/pages/[slug]/route");
let moderation: typeof import("@/app/api/moderering/route");
let store: typeof import("@/lib/page-pictures");
let live: typeof import("@/lib/content/live");

beforeAll(async () => {
  pictures = await import("@/app/api/pages/[slug]/sidebilder/route");
  create = await import("@/app/api/pages/route");
  serve = await import("@/app/bilder/side/[id]/[file]/route");
  pages = await import("@/app/api/pages/[slug]/route");
  adminCookie = await (await import("./support/session")).testSession("admin");
  moderation = await import("@/app/api/moderering/route");
  store = await import("@/lib/page-pictures");
  live = await import("@/lib/content/live");
});

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(__dirname, "fixtures", name)));

let requests = 0;

function request(url: string, init: { method?: string; body?: BodyInit; headers?: Record<string, string>; cookie?: string } = {}) {
  requests++;
  return new NextRequest(new URL(url, ORIGIN), {
    method: init.method ?? "GET",
    body: init.body,
    headers: { origin: ORIGIN, host: "localhost:3333", "x-forwarded-for": `10.1.0.${requests % 250}`, ...(init.cookie ? { cookie: init.cookie } : {}), ...init.headers },
  });
}

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });
const cookieOf = (response: Response) => response.headers.get("set-cookie")?.split(";")[0] ?? "";

async function upload(cookie: string, slug = SLUG) {
  const file = readJpeg(fixture("iphone-o6-gps.jpg"))!;
  const exif = parseExif(exifBlock(file)!)!;
  const large = writeJpeg(file, rebuildExif(exif, { keepGps: true, width: file.width, height: file.height }));
  const small = writeJpeg(file, null);
  const form = new FormData();
  form.set("large", new Blob([large as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }), "stor.jpg");
  form.set("small", new Blob([small as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }), "liten.jpg");
  form.set("credit", " Kari  Nordmann ");
  form.set("keepGps", "0");
  form.set("website", "");
  const response = await pictures.POST(request(`/api/pages/${slug}/sidebilder`, { method: "POST", body: form, cookie }), params({ slug }));
  const data = (await response.json()) as { photo?: { id: number; width: number; height: number }; error?: string };
  return { response, data, cookie: cookie || cookieOf(response) };
}

const getPicture = (id: number, file: string, cookie = "") => serve.GET(request(`/bilder/side/${id}/${file}`, { cookie }), params({ id: String(id), file }));

async function current() {
  const page = await live.getLivePage(SLUG);
  if (!page || "redirect" in page) throw new Error("Kongstind is missing");
  return page;
}

async function save(cookie: string, change: (doc: PageDoc) => void) {
  const page = await current();
  const doc = JSON.parse(JSON.stringify(page.doc)) as PageDoc;
  change(doc);
  const response = await pages.POST(
    request(`/api/pages/${SLUG}`, { method: "POST", body: JSON.stringify({ doc, comment: "Test", parent: page.revisionId }), headers: { "content-type": "application/json" }, cookie }),
    params({ slug: SLUG })
  );
  return { response, data: (await response.json()) as { id?: number; error?: string } };
}

const firstSection = (doc: PageDoc) => doc.sections[0];
const firstText = (doc: PageDoc) => doc.sections.find((section) => section.blocks.length > 0)!;
const imagesIn = (blocks: Block[]): ImageRef[] => blocks.flatMap((block) => (block.type === "image" ? [block.image] : block.type === "gallery" ? block.images : []));

async function hide(id: number, hidden: boolean) {
  return moderation.POST(
    request("/api/moderering", { method: "POST", body: JSON.stringify({ pagePicture: id, hidden }), headers: { "content-type": "application/json", cookie: adminCookie } })
  );
}

describe("pictures uploaded into a page", () => {
  let cookie = "";
  let picture = 0;

  it("serves a waiting picture only to its uploader, never cached", async () => {
    const first = await upload("");
    expect(first.response.status).toBe(200);
    cookie = first.cookie;
    expect(cookie).toMatch(/^dk_visitor=/);
    picture = first.data.photo!.id;

    expect((await getPicture(picture, "liten.jpg")).status).toBe(404);
    const own = await getPicture(picture, "stor.jpg", cookie);
    expect(own.status).toBe(200);
    expect(own.headers.get("cache-control")).toBe("private, no-store");
  });

  it("refuses discussions", async () => {
    const response = await pictures.POST(request(`/api/pages/Diskusjon:${SLUG}/sidebilder`, { method: "POST", body: new FormData(), cookie }), params({ slug: `Diskusjon:${SLUG}` }));
    expect(response.status).toBe(400);
  });

  it("saves a picture into the text, rebuilt from the stored one", async () => {
    const { response } = await save(cookie, (doc) => {
      firstText(doc).blocks.push({
        type: "image",
        // Everything but the id and the caption is the browser's word, and ignored.
        image: { file: "Forfalsket.jpg", upload: picture, src: "images/a/a2/Kongstind.jpg", width: 1, height: 1, credit: "Noen andre", caption: [{ t: "text", v: "Baugen i 2024" }] },
        float: "right",
        framed: true,
      });
    });
    expect(response.status).toBe(200);

    const page = await current();
    const saved = imagesIn(firstText(page.doc).blocks).find((image) => image.upload === picture)!;
    const stored = (await store.storedPagePicture(picture))!;
    const size = readJpeg(stored.bytes)!;
    expect(saved).toEqual({ file: `side-${picture}.jpg`, upload: picture, width: size.width, height: size.height, credit: "Kari Nordmann", caption: [{ t: "text", v: "Baugen i 2024" }] });
    expect(stored.revisionId).toBe(page.revisionId);
    expect(imagesIn(page.page.blocks).some((image) => image.upload === picture)).toBe(true);

    const served = await getPicture(picture, "liten.jpg");
    expect(served.status).toBe(200);
    expect(served.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=120");
  });

  it("refuses another visitor's waiting picture, one for another page, and one that does not exist", async () => {
    const other = await upload("");
    const elsewhere = await upload(cookie, OTHER);
    for (const id of [other.data.photo!.id, elsewhere.data.photo!.id, 999999]) {
      const { response, data } = await save(cookie, (doc) => {
        firstText(doc).blocks.push({ type: "image", image: { file: "", upload: id }, float: "none", framed: false });
      });
      expect(response.status).toBe(400);
      expect(data.error).toMatch(/Fant ikke et av bildene/);
    }
  });

  it("adds uploads to a gallery the page has, or makes a new gallery of them, but no other pictures", async () => {
    const added = (await upload(cookie)).data.photo!.id;
    const fresh = (await upload(cookie)).data.photo!.id;
    const { response } = await save(cookie, (doc) => {
      const blocks = doc.sections.flatMap((section) => section.blocks);
      const gallery = blocks.find((block) => block.type === "gallery");
      if (gallery?.type !== "gallery") throw new Error("Kongstind has a gallery");
      gallery.images.push({ file: "", upload: added });
      firstText(doc).blocks.push({ type: "gallery", images: [{ file: "", upload: fresh }] });
    });
    expect(response.status).toBe(200);
    expect(uploadsInDoc((await current()).doc)).toEqual(expect.arrayContaining([picture, added, fresh]));

    // An archive picture beside an upload: its name and size are the archive's, whatever the browser says (docs/full-editing.md).
    const another = (await upload(cookie)).data.photo!.id;
    const [stored, width, height] = [...getMediaIndex().values()].find((entry) => entry.length === 3) as [string, number, number];
    const mixed = await save(cookie, (doc) => {
      firstText(doc).blocks.push({ type: "gallery", images: [{ file: "x.jpg", src: stored, width: 10, height: 10 }, { file: "", upload: another }] });
    });
    expect(mixed.response.status).toBe(200);
    const made = (await current()).doc.sections.flatMap((section) => section.blocks).find((block) => block.type === "gallery" && block.images.some((image) => image.upload === another));
    expect(made?.type === "gallery" ? made.images[0] : null).toMatchObject({ src: stored, width, height, file: stored.slice(stored.lastIndexOf("/") + 1).replaceAll("_", " ") });

    // A picture the archive doesn't have is refused.
    const refused = await save(cookie, (doc) => {
      firstText(doc).blocks.push({ type: "gallery", images: [{ file: "Fake.jpg", src: "images/0/00/Finnes_ikke.jpg", width: 10, height: 10 }] });
    });
    expect(refused.response.status).toBe(400);

    // Removing an upload from a gallery that holds the page's own pictures is fine.
    const removed = await save(cookie, (doc) => {
      for (const section of doc.sections)
        for (const block of section.blocks) if (block.type === "gallery") block.images = block.images.filter((image) => image.upload !== added);
    });
    expect(removed.response.status).toBe(200);
  });

  it("hides a picture: gone from the page and its file, and the page still saves", async () => {
    expect((await hide(picture, true)).status).toBe(200);
    expect((await getPicture(picture, "stor.jpg")).status).toBe(404);
    expect((await getPicture(picture, "stor.jpg", cookie)).status).toBe(404);

    const page = await current();
    expect(uploadsInDoc(page.doc)).not.toContain(picture);
    expect(imagesIn(page.page.blocks).some((image) => image.upload === picture)).toBe(false);

    const { response } = await save("", (doc) => {
      firstText(doc).blocks.push({ type: "paragraph", content: [{ t: "text", v: "Etter skjulingen." }] });
    });
    expect(response.status).toBe(200);

    // A save made from the page as it was before (picture still in it) is refused, not stored with it.
    const stale = await save(cookie, (doc) => {
      firstText(doc).blocks.push({ type: "image", image: { file: "", upload: picture }, float: "none", framed: false });
    });
    expect(stale.response.status).toBe(400);
  });

  it("takes pictures uploaded while a page is made: this visitor's, under the name it had then too", async () => {
    const TITLE = "Ny side med bilder";
    const made = (await upload(cookie, "Ny_side_med_bilder")).data.photo!.id;
    const renamed = (await upload(cookie, "Navnet_jeg_ga_opp")).data.photo!.id;
    const stranger = (await upload("", "Ny_side_med_bilder")).data.photo!.id;
    // Not a name a page could have, and not the name of a page that is there: no upload for a new page.
    expect((await upload(cookie, "a")).response.status).toBe(404);

    const makePage = async (ids: number[]) => {
      const { newDoc } = await import("@/lib/doc/page-doc");
      const doc = newDoc("article", TITLE);
      const [first, ...rest] = ids;
      doc.fields.image = { upload: first, credit: "", width: 1, height: 1, alt: "" };
      firstSection(doc).blocks.push({ type: "paragraph", content: [{ t: "text", v: "Med bilder." }] }, ...rest.map((id): Block => ({ type: "image", image: { file: "", upload: id }, float: "right", framed: true })));
      const response = await create.POST(request("/api/pages", { method: "POST", body: JSON.stringify({ kind: "article", title: TITLE, doc, comment: null }), headers: { "content-type": "application/json" }, cookie }));
      return { response, data: (await response.json()) as { slug?: string; error?: string } };
    };

    const refused = await makePage([made, stranger]);
    expect(refused.response.status).toBe(400);
    expect(refused.data.error).toMatch(/Fant ikke et av bildene/);

    const { response, data } = await makePage([made, renamed]);
    expect(response.status).toBe(200);
    expect(data.slug).toBe("Ny_side_med_bilder");
    const page = await live.getLivePage("Ny_side_med_bilder");
    if (!page || "redirect" in page) throw new Error("the new page is missing");
    expect(uploadsInDoc(page.doc).sort()).toEqual([made, renamed].sort());
    expect(page.doc.fields.image).toMatchObject({ upload: made, credit: "Kari Nordmann" });
    for (const id of [made, renamed]) expect((await store.storedPagePicture(id))!.revisionId).toBe(page.revisionId);
    expect((await store.storedPagePicture(stranger))!.revisionId).toBeNull();
    expect((await getPicture(renamed, "liten.jpg")).status).toBe(200);
  });

  it("takes an upload as the main picture: claimed with the version, served to all, gone from page and cards when hidden", async () => {
    const main = (await upload(cookie)).data.photo!.id;
    const strangers = (await upload("")).data.photo!.id;
    const refused = await save(cookie, (doc) => {
      doc.fields.image = { upload: strangers, credit: "", width: 1, height: 1, alt: "" };
    });
    expect(refused.response.status).toBe(400);

    const { response } = await save(cookie, (doc) => {
      // Size and photographer are the browser's word, and ignored.
      doc.fields.image = { upload: main, credit: "Noen andre", width: 1, height: 1, alt: "Baugen" };
    });
    expect(response.status).toBe(200);
    const page = await current();
    const stored = (await store.storedPagePicture(main))!;
    const size = readJpeg(stored.bytes)!;
    const expected = { upload: main, credit: "Kari Nordmann", width: size.width, height: size.height, alt: "Baugen" };
    expect(page.doc.fields.image).toEqual(expected);
    expect(page.page.image).toEqual(expected);
    expect(stored.revisionId).toBe(page.revisionId);
    expect((await getPicture(main, "stor.jpg")).status).toBe(200);
    const card = async () => (await live.getLiveEntries()).find((entry) => entry.slug === SLUG)?.image ?? null;
    expect(await card()).toEqual(expected);

    expect((await hide(main, true)).status).toBe(200);
    const hidden = await current();
    expect(hidden.doc.fields.image).toBeNull();
    expect(hidden.page.image).toBeNull();
    expect(await card()).toBeNull();
    expect((await hide(main, false)).status).toBe(200);
  });

  it("sweeps waiting pictures after a day, and keeps saved ones", async () => {
    const waiting = (await upload(cookie)).data.photo!.id;
    await store.sweepPagePictures(new Date(Date.now() + 25 * 60 * 60 * 1000));
    expect(await store.storedPagePicture(waiting)).toBeNull();
    expect(await store.storedPagePicture(picture)).not.toBeNull();
  });
});
