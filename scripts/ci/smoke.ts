/** Test the extracted release with disposable SQLite files and a loopback-only server. */
import { Database } from "bun:sqlite";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { join } from "node:path";
import displayCopies from "@/content/display-copies.json";
import { getImportedDoc } from "@/lib/content/load";
import { newDoc } from "@/lib/doc/page-doc";
import { displayPath } from "@/lib/media-url";
import { getPictureFacts } from "@/lib/pictures";
import { ABOUT_SLUG } from "@/lib/wiki-namespaces";

const tmp = process.argv[2];
const edits = "file:" + join(tmp, "edits.sqlite");
const media = join(tmp, "media.sqlite");
const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const pictures = new Database(media, { create: true });
pictures.exec("create table media_files(path text primary key, content blob)");
// Exercise every original path and display copy without downloading the
// archive. The separate replay against real pictures checks their contents.
const insert = pictures.prepare("insert into media_files values (?, ?)");
pictures.transaction(() => {
  for (const path of Object.keys(getPictureFacts())) {
    insert.run(path, image);
    if (Object.hasOwn(displayCopies, path)) insert.run(displayPath(path), image);
  }
})();
pictures.close();

// Simulate revisions made before the new code was installed. The build
// never saw them, so stale prerendered HTML will fail on the first request.
process.env.EDITS_DATABASE_URL = edits;
const { saveRevision } = await import("@/lib/revisions");
const marker = crypto.randomUUID();
for (const slug of ["Spring", ABOUT_SLUG]) {
  const doc = structuredClone(getImportedDoc(slug)!.doc);
  doc.sections[0].blocks.push({ type: "paragraph", content: [{ t: "text", v: marker }] });
  await saveRevision({ slug, doc, parentId: null, comment: null });
}
const place = newDoc("dive_site", "Kontrollvika");
place.fields.lat = 60;
place.fields.lon = 5;
await saveRevision({ slug: place.title, doc: place, parentId: null, comment: null });

const socket = createServer().listen(0, "127.0.0.1");
await once(socket, "listening");
const address = socket.address();
assert(address && typeof address !== "string");
socket.close();
await once(socket, "close");
const local = "http://127.0.0.1:" + address.port;
const origin = "https://dykkepedia.example";
const accounts = process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "true";
const server = spawn("node", ["serve.mjs"], {
  cwd: join(tmp, "site"),
  env: {
    PATH: process.env.PATH, NODE_ENV: "production", PORT: String(address.port), DYKKEPEDIA_ORIGIN: origin,
    EDITS_DATABASE_URL: edits, TURSO_DATABASE_URL: "file:" + media,
    NEXT_TELEMETRY_DISABLED: "1",
    ...(accounts
      ? { ACCOUNT_ORIGIN: origin, ACCOUNT_MAIL_FROM: "test@example.invalid", ACCOUNT_SMTP_URL: "smtps://mail.example.invalid" }
      : { MODERATION_TOKEN: crypto.randomUUID() }),
  },
  stdio: "inherit",
});
const exited = once(server, "exit");
const headers = { "x-forwarded-host": new URL(origin).host, "x-forwarded-proto": "https" };

async function read(path: string, status = 200) {
  let url = new URL(path, local);
  for (let i = 0; i < 6; i++) {
    const res = await fetch(local + url.pathname + url.search, { headers, redirect: "manual", signal: AbortSignal.timeout(20000) });
    if (res.status === 307 || res.status === 308) {
      const location = res.headers.get("location");
      assert(location, path);
      url = new URL(location, origin);
      assert.equal(url.origin, origin, "Redirect outside the public host for " + path + ": " + location);
      await res.body?.cancel();
      continue;
    }
    assert.equal(res.status, status, path + " returned " + res.status);
    return res;
  }
  throw Error("Redirect loop for " + path);
}
async function expectText(path: string, text: string) {
  assert((await (await read(path)).text()).includes(text), "Missing expected content at " + path);
}

try {
  for (let i = 0; i < 150; i++) {
    assert.equal(server.exitCode, null, "Server exited before accepting requests");
    if (await fetch(local + "/robots.txt").then(r => r.ok, () => false)) break;
    await Bun.sleep(100);
  }
  await expectText("/robots.txt", "Disallow: /");
  const code = `async () => dykkepedia.request({path:"/text", query:{slug:"Spring"}})[0].text.match(/${marker}/)?.[0]`;
  const mcp = await fetch(local + "/mcp", {
    method: "POST", headers: { ...headers, "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "execute", arguments: { code } } }),
  });
  assert((await mcp.text()).includes(marker), "MCP worker must read the current public revision");
  await read("/konto", accounts ? 200 : 404);
  if (accounts) {
    assert.deepEqual(await (await read("/api/konto?status")).json(), { signedIn: false });
    const login = (source: string) => fetch(local + "/api/konto", {
      method: "POST", headers: { ...headers, origin: source, "content-type": "application/json" },
      body: JSON.stringify({ action: "login" }),
    });
    assert.equal((await login("https://other.example")).status, 403);
    const challenge = await login(origin);
    assert.equal(challenge.status, 200);
    assert.equal((await challenge.json()).options.rpId, new URL(origin).hostname);
    await expectText("/wiki/Bruker:HenningS", "Er dette profilen din?");
    await expectText("/wiki/Bruker%3AHenningS", "Er dette profilen din?");
  } else {
    await read("/api/konto", 404);
  }
  await read("/api/moderering", 401);
  await read("/vendor/maplibre-gl-worker.mjs");
  await expectText("/wiki/Spring", marker);
  await expectText("/om", marker);
  for (const path of ["/", "/oversikt", "/api/sok?q=Kontrollvika"]) await expectText(path, place.title);
  await expectText("/mediawiki/index.php?title=Spring&oldid=1139", 'aria-label="Versjon"');
  await expectText("/wiki/Dykkepedia_Team", "Dykkepedia Team");
  await expectText("/wiki/D/S_Afrika", "Afrika");
  await expectText("/wiki/Spring?action=history&feed=atom", origin + "/wiki/Spring");
  await expectText("/wiki/Fil:Ds_spring1.JPG", "Vis originalfilen");
  const picture = await read("/mediawiki/images/4/41/Ds_spring1.JPG");
  assert(image.equals(Buffer.from(await picture.arrayBuffer())), "Original image");
  const optimized = await fetch(local + "/_next/image?url=%2Fmedia%2Fimages%2F4%2F41%2FDs_spring1.JPG&w=256&q=75", {
    headers: { accept: "image/webp" }, redirect: "error", signal: AbortSignal.timeout(20000),
  });
  assert.equal(optimized.headers.get("content-type"), "image/webp", "Native image resizer");
  assert((await optimized.arrayBuffer()).byteLength > 0);

  const write = (country: string) => fetch(local + "/api/pages/Spring", {
    method: "POST", redirect: "error",
    headers: { ...headers, origin, "content-type": "application/json", "x-vercel-ip-country": "NO", "x-dykkepedia-country": country },
    body: JSON.stringify({ restore: "import" }),
  });
  for (const country of ["", "DE"]) assert.equal((await write(country)).status, 403);
  assert.equal((await write("NO")).status, 200);
  assert(!(await (await read("/wiki/Spring")).text()).includes(marker), "Stale HTML after saving");
  console.log("Replaying historical links with a test image at each archived path.");
  const replay = spawn("bun", ["scripts/wiki/check-links.ts", String(address.port)], { stdio: "inherit" });
  const [status] = await once(replay, "exit");
  assert.equal(status, 0, "Historical links");
  console.log("Standalone release passed. Checked live edits, map, search, legacy URLs, pictures, access and cache invalidation.");
} finally {
  server.kill("SIGTERM");
  await exited;
}
