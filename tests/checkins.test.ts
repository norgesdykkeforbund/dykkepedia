// @vitest-environment node
/**
 * The check-in routes end to end against a throwaway database: upload,
 * GPS stripping, posting, serving, hiding and deleting.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { exifFacts, parseExif, rebuildExif } from "@/lib/upload/exif";
import { exifBlock, metadataIn, readJpeg, writeJpeg } from "@/lib/upload/jpeg";

// lib/db.ts reads its address when first imported, which happens in beforeAll.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dk-checkins-"));
process.env.EDITS_DATABASE_URL = `file:${dir}/edits.sqlite`;
let adminCookie: string;

const ORIGIN = "http://localhost:3333";
const SITE = "Alverstraumen";
const CLUB = "Ægir_Dykkerklubb";

type Route = typeof import("@/app/api/pages/[slug]/kommentarer/route");
let comments: Route;
let photos: typeof import("@/app/api/pages/[slug]/bilder/route");
let serve: typeof import("@/app/bilder/innsjekk/[id]/[file]/route");
let moderation: typeof import("@/app/api/moderering/route");
let store: typeof import("@/lib/checkins/store");

beforeAll(async () => {
  comments = await import("@/app/api/pages/[slug]/kommentarer/route");
  photos = await import("@/app/api/pages/[slug]/bilder/route");
  serve = await import("@/app/bilder/innsjekk/[id]/[file]/route");
  adminCookie = await (await import("./support/session")).testSession("admin");
  moderation = await import("@/app/api/moderering/route");
  store = await import("@/lib/checkins/store");
});

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(__dirname, "fixtures", name)));

/** As the browser sends it: upright (Orientation 1), EXIF rebuilt with GPS still in; the small without metadata. */
function upload(name = "iphone-o6-gps.jpg") {
  const file = readJpeg(fixture(name))!;
  const exif = parseExif(exifBlock(file)!)!;
  return { large: writeJpeg(file, rebuildExif(exif, { keepGps: true, width: file.width, height: file.height })), small: writeJpeg(file, null) };
}

let requests = 0;

/** A request from this site; each from its own address, so the per-address rate limits stay out of the way. */
function request(url: string, init: { method?: string; body?: BodyInit; headers?: Record<string, string>; cookie?: string } = {}) {
  requests++;
  return new NextRequest(new URL(url, ORIGIN), {
    method: init.method ?? "GET",
    body: init.body,
    headers: { origin: ORIGIN, host: "localhost:3333", "x-forwarded-for": `10.0.0.${requests % 250}`, ...(init.cookie ? { cookie: init.cookie } : {}), ...init.headers },
  });
}

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

function cookieOf(response: Response) {
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

async function uploadPhoto(cookie: string, keepGps: boolean, slug = SITE) {
  const { large, small } = upload();
  const form = new FormData();
  form.set("large", new Blob([large as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }), "stor.jpg");
  form.set("small", new Blob([small as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }), "liten.jpg");
  form.set("credit", "  Kari   Nordmann ");
  form.set("keepGps", keepGps ? "1" : "0");
  form.set("website", "");
  const response = await photos.POST(request(`/api/pages/${slug}/bilder`, { method: "POST", body: form, cookie }), params({ slug }));
  return { response, data: (await response.json()) as { photo?: { id: number; gpsKept: boolean; takenAt: string | null }; error?: string } };
}

async function post(cookie: string, body: unknown, slug = SITE) {
  const response = await comments.POST(
    request(`/api/pages/${slug}/kommentarer`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" }, cookie }),
    params({ slug })
  );
  return { response, data: (await response.json()) as { comment?: import("@/lib/checkins/rules").PublicComment; error?: string } };
}

const getPhoto = (id: number, file: string, headers: Record<string, string> = {}) => serve.GET(request(`/bilder/innsjekk/${id}/${file}`, { headers }), params({ id: String(id), file }));

describe("check-ins", () => {
  let cookie = "";
  let photoId = 0;
  let commentId = 0;

  it("stores an uploaded photo without its GPS position unless kept", async () => {
    const first = await uploadPhoto("", false);
    expect(first.response.status).toBe(200);
    cookie = cookieOf(first.response);
    expect(cookie).toMatch(/^dk_visitor=/);
    photoId = first.data.photo!.id;
    expect(first.data.photo).toMatchObject({ gpsKept: false, takenAt: "2021-06-03T22:13:47" });

    const stored = (await store.storedPhoto(photoId))!;
    expect(stored.commentId).toBeNull();
    const data = parseExif(exifBlock(readJpeg(stored.bytes)!)!)!;
    expect(data.gps).toEqual([]);
    expect(exifFacts(data).takenAt).toBe("2021-06-03T22:13:47");
    expect(metadataIn(readJpeg(stored.small)!)).toEqual({ exif: false, other: false });

    const kept = await uploadPhoto(cookie, true);
    expect(kept.data.photo?.gpsKept).toBe(true);
    const keptBytes = (await store.storedPhoto(kept.data.photo!.id))!.bytes;
    expect(exifFacts(parseExif(exifBlock(readJpeg(keptBytes)!)!)).gps?.lat).toBeCloseTo(59.4175, 3);
  });

  it("is not served before it is posted", async () => {
    expect((await getPhoto(photoId, "liten.jpg")).status).toBe(404);
  });

  it("posts a check-in with dive facts and photos, text optional", async () => {
    const { response, data } = await post(cookie, { author: "Kari", body: "", photos: [photoId], checkin: { divedOn: "2021-06-03", visibility: "8,5", waterTemp: 11, depth: "" } });
    expect(response.status).toBe(200);
    commentId = data.comment!.id;
    expect(data.comment).toMatchObject({ body: "", checkin: { divedOn: "2021-06-03", visibility: 8.5, waterTemp: 11, depth: null } });
    expect(data.comment!.photos.map((photo) => photo.id)).toEqual([photoId]);
    expect(data.comment!.photos[0].photographer).toBe("Kari Nordmann");
  });

  it("serves posted photos with a short cache, and answers 304 to the same ETag", async () => {
    const response = await getPhoto(photoId, "stor.jpg");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=120");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(exifFacts(parseExif(exifBlock(readJpeg(bytes)!)!)).gps).toBeNull();
    const etag = response.headers.get("etag")!;
    expect((await getPhoto(photoId, "stor.jpg", { "if-none-match": etag })).status).toBe(304);
    expect((await getPhoto(photoId, "original.jpg")).status).toBe(404);
  });

  it("lists check-ins with the comments", async () => {
    const response = await comments.GET(request(`/api/pages/${SITE}/kommentarer`, { cookie }), params({ slug: SITE }));
    const { comments: list } = (await response.json()) as { comments: import("@/lib/checkins/rules").PublicComment[] };
    const mine = list.find((comment) => comment.id === commentId)!;
    expect(mine.mine).toBe(true);
    expect(mine.photos).toHaveLength(1);
  });

  it("stops serving a photo once it is hidden, ETag or not, and shows it again", async () => {
    const hide = (hidden: boolean) =>
      moderation.POST(
        request("/api/moderering", { method: "POST", body: JSON.stringify({ photo: photoId, hidden }), headers: { "content-type": "application/json", cookie: adminCookie } })
      );
    const etag = (await getPhoto(photoId, "liten.jpg")).headers.get("etag")!;
    expect((await hide(true)).status).toBe(200);
    for (const file of ["liten.jpg", "stor.jpg"]) {
      const response = await getPhoto(photoId, file);
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    expect((await getPhoto(photoId, "liten.jpg", { "if-none-match": etag })).status).toBe(404);
    const listed = (await (await comments.GET(request(`/api/pages/${SITE}/kommentarer`), params({ slug: SITE }))).json()) as { comments: import("@/lib/checkins/rules").PublicComment[] };
    expect(listed.comments.find((comment) => comment.id === commentId)!.photos).toEqual([]);
    expect((await hide(false)).status).toBe(200);
    expect((await getPhoto(photoId, "liten.jpg")).status).toBe(200);
  });

  it("stops serving the photos of a hidden comment", async () => {
    const hideComment = (hidden: boolean) =>
      moderation.POST(
        request("/api/moderering", { method: "POST", body: JSON.stringify({ id: commentId, hidden }), headers: { "content-type": "application/json", cookie: adminCookie } })
      );
    await hideComment(true);
    expect((await getPhoto(photoId, "stor.jpg")).status).toBe(404);
    await hideComment(false);
    expect((await getPhoto(photoId, "stor.jpg")).status).toBe(200);
  });

  it("leaves out a photo-only check-in whose photos are all hidden", async () => {
    const id = (await uploadPhoto(cookie, false)).data.photo!.id;
    const posted = (await post(cookie, { body: "", photos: [id] })).data.comment!.id;
    const listed = async () => ((await (await comments.GET(request(`/api/pages/${SITE}/kommentarer`), params({ slug: SITE }))).json()) as { comments: Array<{ id: number }> }).comments.map((comment) => comment.id);
    expect(await listed()).toContain(posted);
    await moderation.POST(
      request("/api/moderering", { method: "POST", body: JSON.stringify({ photo: id, hidden: true }), headers: { "content-type": "application/json", cookie: adminCookie } })
    );
    expect(await listed()).not.toContain(posted);
  });

  it("refuses photos that are not the visitor's, already posted, or too many", async () => {
    const other = await uploadPhoto("", false);
    const otherCookie = cookieOf(other.response);
    expect((await post(cookie, { body: "Fint dykk", photos: [other.data.photo!.id] })).response.status).toBe(400);
    expect((await post(otherCookie, { body: "Igjen", photos: [photoId] })).response.status).toBe(400);
    expect((await post("", { body: "Ny", photos: [other.data.photo!.id] })).response.status).toBe(400);
    expect((await post(otherCookie, { body: "Mange", photos: [1, 2, 3, 4, 5, 6, 7] })).data.error).toMatch(/Høyst 6/);
    // A refused post saves nothing: the photo still waits and can be posted.
    expect((await post(otherCookie, { body: "Nå", photos: [other.data.photo!.id] })).response.status).toBe(200);
  });

  it("checks the dive facts and needs text or a photo", async () => {
    expect((await post(cookie, { body: "", photos: [] })).data.error).toBe("Skriv en kommentar.");
    expect((await post(cookie, { body: "Sikt", checkin: { divedOn: "2999-01-01" } })).data.error).toMatch(/fram i tid/);
    expect((await post(cookie, { body: "Sikt", checkin: { divedOn: "2024-02-30" } })).data.error).toMatch(/datoen/);
    expect((await post(cookie, { body: "Sikt", checkin: { divedOn: "2024-02-03", visibility: 400 } })).data.error).toMatch(/Sikt/);
  });

  it("keeps check-ins to dive sites and wrecks; plain comments still work elsewhere", async () => {
    expect((await uploadPhoto(cookie, false, CLUB)).response.status).toBe(400);
    expect((await post(cookie, { body: "Hei", checkin: { divedOn: "2024-02-03" } }, CLUB)).response.status).toBe(400);
    expect((await post(cookie, { body: "Hei fra klubben" }, CLUB)).response.status).toBe(200);
  });

  it("refuses a sideways or broken file", async () => {
    const form = new FormData();
    form.set("large", new Blob([fixture("iphone-o6-gps.jpg") as Uint8Array<ArrayBuffer>]), "stor.jpg");
    form.set("small", new Blob([upload().small as Uint8Array<ArrayBuffer>]), "liten.jpg");
    form.set("credit", "Kari");
    const response = await photos.POST(request(`/api/pages/${SITE}/bilder`, { method: "POST", body: form, cookie }), params({ slug: SITE }));
    expect(response.status).toBe(400);
    const noCredit = new FormData();
    noCredit.set("large", new Blob([upload().large as Uint8Array<ArrayBuffer>]), "stor.jpg");
    noCredit.set("small", new Blob([upload().small as Uint8Array<ArrayBuffer>]), "liten.jpg");
    noCredit.set("credit", "   ");
    expect(((await (await photos.POST(request(`/api/pages/${SITE}/bilder`, { method: "POST", body: noCredit, cookie }), params({ slug: SITE }))).json()) as { error: string }).error).toMatch(/Foto/);
  });

  it("deletes a check-in's photos with the comment, and sweeps photos never posted", async () => {
    const response = await comments.DELETE(request(`/api/pages/${SITE}/kommentarer?id=${commentId}`, { method: "DELETE", cookie }), params({ slug: SITE }));
    expect(response.status).toBe(200);
    expect(await store.storedPhoto(photoId)).toBeNull();
    expect((await getPhoto(photoId, "liten.jpg")).status).toBe(404);

    const waiting = (await uploadPhoto(cookie, false)).data.photo!.id;
    await store.sweepPhotos(new Date(Date.now() + 25 * 60 * 60 * 1000));
    expect(await store.storedPhoto(waiting)).toBeNull();
  });
});
