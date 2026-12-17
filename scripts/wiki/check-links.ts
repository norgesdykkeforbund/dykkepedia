/**
 * Replay historical GET requests against a local production build. No writes,
 * external traffic or private export. Run with bun scripts/wiki/check-links.ts PORT.
 */
import { getArchivedTalk } from "@/lib/content/archive";
import { getImportedDoc } from "@/lib/content/load";
import { resolveKnownSlug } from "@/lib/content/namespaces";
import { oldWikiHistories } from "@/lib/history";
import { linkIndex } from "@/lib/legacy";
import { replacement } from "@/lib/legacy/shortcuts";
import { descriptionOnly, filePage, fileTitle } from "@/lib/legacy/media";
import { displaySrc, mediaUrl } from "@/lib/media-url";
import { getPictureFacts } from "@/lib/pictures";
import { stripMetadata } from "@/lib/upload/strip-metadata";
import { readingHref, wikiHref } from "@/lib/wiki-namespaces";

const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Expected the port number of a local next start");
const base = "http://127.0.0.1:" + port;
const failures: string[] = [];
const stats = new Map<string, number>();
const count = (key: string) => stats.set(key, (stats.get(key) ?? 0) + 1);
const oldPath = (title: string) => wikiHref(title).replaceAll("%2F", "/");
const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");
const normalized = (path: string) => new URL(path, base).pathname.replace(/%3A/gi, ":") + new URL(path, base).search;

async function follow(path: string) {
  let url = new URL(path, base);
  for (let hop = 0; hop <= 4; hop++) {
    if (url.origin !== base) throw new Error("external redirect");
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30000) });
    if (response.status >= 300 && response.status < 400 && response.headers.has("location")) {
      url = new URL(response.headers.get("location")!, url);
      await response.body?.cancel();
      continue;
    }
    return { response, url };
  }
  throw new Error("too many redirects");
}

async function read(path: string, expected: string, check: (res: Response) => Promise<boolean>) {
  const { response, url } = await follow(path);
  if (response.status !== 200 || normalized(url.href) !== normalized(expected)) {
    await response.body?.cancel();
    throw new Error(`${response.status} ${url.pathname}${url.search} (expected ${expected})`);
  }
  if (!await check(response)) throw new Error("unexpected content at " + expected);
}

async function replay<T>(label: string, items: T[], test: (item: T) => Promise<void>) {
  let next = 0;
  const before = failures.length;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < items.length) {
      const item = items[next++];
      try {
        await test(item);
      } catch (error) {
        failures.push(`${label} ${String(item)}: ${error}`);
      }
    }
  }));
  console.log(label, items.length, "checked,", failures.length - before, "failed");
}

const html = async (response: Response) => (await response.text()).includes("<h1");
const retired = new Set(["BUGLIST", "Dykkewiki_todolist", "Dykkewiki_todolist_utført", "Sandbox"]);
const targets = new Map<string, string>();

// Compare final URLs with canonical article identities, including redirects.
await replay("Titles", [...linkIndex().pages.values()], async title => {
  if (retired.has(title)) {
    const response = await fetch(base + oldPath(title), { redirect: "manual" });
    if (response.status !== 410 || !(await response.text()).includes("/om#kildekode")) throw new Error("missing retirement notice");
    count("retired project shortcuts");
    return;
  }
  const slug = resolveKnownSlug(title);
  const file = filePage(title);
  const description = descriptionOnly(title);
  const target = file ? wikiHref(fileTitle(file)) : description ? wikiHref(description.slug) : slug === "Forside" ? "/oversikt" : slug ? readingHref(slug) : replacement(title);
  if (!target) throw new Error("no destination");
  targets.set(title, target);
  await read(oldPath(title), target, async response => {
    if (description) return (await response.text()).includes("Filen mangler i arkivet.");
    if (!file) return html(response);
    const body = await response.text();
    return body.includes(mediaUrl(file)!.replaceAll("'", "&#x27;")) && body.includes("Vis originalfilen");
  });
  count(file ? "file pages" : description ? "descriptions without files" : "other pages");
});

await replay("Page IDs", [...linkIndex().pages], async ([id, title]) => {
  const path = "/mediawiki/index.php?curid=" + id;
  if (retired.has(title)) {
    const { response } = await follow(path);
    if (response.status !== 410) throw new Error("missing retirement notice");
    return;
  }
  await read(path, targets.get(title)!, html);
});

const shortcuts = [...linkIndex().revisions].filter(([, title]) =>
  !Object.hasOwn(oldWikiHistories(), title) && !retired.has(title) && !title.includes(":") && replacement(title));
await replay("Redirect revisions", shortcuts, async ([id, title]) => {
  await read("/index.php?oldid=" + id, targets.get(title)!, html);
});

const histories = Object.entries(oldWikiHistories()).flatMap(([slug, history]) =>
  history.revisions.map(({ id }) => [slug, id, history.base === id ? "import" : "w" + id] as const));
await replay("Revisions", histories, async ([title, id, key]) => {
  const slug = resolveKnownSlug(title);
  if (!slug || !getImportedDoc(slug) || (slug.startsWith("Diskusjon:") && getArchivedTalk(slug)?.source.replaceAll(" ", "_") !== title)) {
    const request = base + "/mediawiki/index.php?" + new URLSearchParams({ title, oldid: String(id) });
    const { response } = await follow(request);
    const body = await response.text();
    if (![200, 404].includes(response.status) || !body.includes("Denne versjonen finnes ikke i arkivet.")) throw new Error("silent revision substitution");
    count(title.startsWith("Diskusjon:") ? "empty or redirected discussions" : "retired query-list revisions");
    return;
  }
  await read("/mediawiki/index.php?" + new URLSearchParams({ title, oldid: String(id) }), wikiHref(slug) + "/historikk?vis=" + key,
    async response => (await response.text()).includes('aria-label="Versjon"'));
  count("shown revisions");
});

// Compare the exact stored key, including decomposed Unicode and letter case.
// Do not issue the 2,097 original-image downloads against a shared server.
const files = Object.keys(getPictureFacts());
await replay("Originals", files, async file => {
  const path = "/mediawiki/" + encodePath(file.normalize());
  await read(path, mediaUrl(file)!, async response => {
    const bytes = new Uint8Array(await response.arrayBuffer());
    const clean = stripMetadata(bytes);
    return response.headers.get("content-type")?.startsWith("image/") === true && clean !== null && Buffer.from(bytes).equals(clean);
  });
});
await replay("Thumbnails", files, async file => {
  const key = file.normalize().slice("images/".length);
  const path = "/mediawiki/images/thumb/" + encodePath(key + "/220px-" + key.split("/").pop());
  const response = await fetch(base + path, { redirect: "manual" });
  await response.body?.cancel();
  const dest = displaySrc(mediaUrl(file)!);
  if (response.status !== 308 || response.headers.get("location") !== dest) throw new Error("wrong thumbnail");
  if (dest !== mediaUrl(file)) {
    await read(dest, dest, async copy => {
      await copy.body?.cancel();
      return copy.headers.get("content-type")?.startsWith("image/") === true;
    });
  }
});

console.log(Object.fromEntries(stats));
if (failures.length) {
  console.error(failures.slice(0, 30).join("\n"));
  process.exitCode = 1;
}
