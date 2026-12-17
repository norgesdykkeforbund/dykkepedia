/**
 * Build the public page-ID index for curid, permanent links and file aliases.
 * Run locally with the private export. Never copy raw revisions, authors,
 * user IDs or hidden titles into the published file.
 */
import fs from "node:fs";
import path from "node:path";
import { parseWikiText } from "./lib/wikitext/parse";
import { getPictureFacts } from "@/lib/pictures";
import { resolveInNamespace } from "@/lib/content/namespaces";
import { getPerson } from "@/lib/content/archive";

const source = "data/dykkepedia-com";
type Revision = { pageid: number; revid: number; ns: number; title: string; text: string; timestamp: string };
const latest = new Map<number, Revision>();
for (const line of fs.readFileSync(path.join(source, "revisions.jsonl"), "utf8").split("\n")) {
  if (!line) continue;
  const revision: Revision = JSON.parse(line);
  if (revision.revid > (latest.get(revision.pageid)?.revid ?? 0)) latest.set(revision.pageid, revision);
}

const files = new Set(Object.keys(getPictureFacts()).map(file => path.basename(file).normalize()));
const aliases = new Map<string, string>();
const images: { name: string; url: string }[] = JSON.parse(fs.readFileSync(path.join(source, "images.json"), "utf8"));
for (const image of images) {
  const name = image.name.replaceAll(" ", "_").normalize();
  const stored = decodeURIComponent(path.basename(image.url)).normalize();
  if (!files.has(stored)) throw new Error("Missing published file for " + name);
  if (name !== stored) aliases.set("Fil:" + name, "Fil:" + stored);
}

// Some public file pages have a description but the media was already
// missing in MediaWiki. Keep these separate from the downloadable pictures.
const descriptions: Record<string, object> = {};
const rows: [number, number, string][] = [];
for (const { ns, title, text, pageid, revid, timestamp } of latest.values()) {
  const slug = title.replaceAll(" ", "_").normalize();
  const target = text.match(/^#(?:redirect|omdirigering)\s*\[\[:?([^\]|#]+)/i)?.[1]?.trim().replaceAll(" ", "_").normalize();
  if (ns === 6 && target?.startsWith("Fil:") && files.has(target.slice(4))) aliases.set(slug, target);
  if (ns === 0 && target && /^(?:Category|Kategori|Bruker|Dykkepedia):/i.test(target)) {
    const resolved = /^(?:Category|Kategori):/i.test(target) ? target : resolveInNamespace(target);
    if (resolved) aliases.set(slug, resolved);
  }
  if (ns === 6 && !files.has(slug.slice(4)) && !aliases.has(slug)) {
    descriptions[slug] = {
      updatedAt: timestamp,
      blocks: parseWikiText(text, { title }).blocks,
    };
  }
  if (ns === 0 || ns === 14 || ns === 6) {
    rows.push([pageid, revid, slug]);
  } else if ([1, 2, 4].includes(ns)) {
    const resolved = resolveInNamespace(slug);
    if (resolved && (ns !== 2 || getPerson(resolved)?.userPage)) {
      rows.push([pageid, revid, slug]);
      if (ns !== 2 && slug !== resolved) aliases.set(slug, resolved);
    }
  }
}
const lines = rows.sort(([a], [b]) => a - b).map(row => JSON.stringify(row));
const output = '{"aliases":' + JSON.stringify(Object.fromEntries([...aliases].sort())) + ',"pages":[\n' + lines.join(",\n") + "\n]}\n";
for (const [dest, data] of [
  ["content/archive/links.json", output],
  ["content/archive/file-descriptions.json", JSON.stringify(descriptions, null, 2) + "\n"],
]) {
  if (process.argv.includes("--write")) fs.writeFileSync(dest, data);
  else if (fs.readFileSync(dest, "utf8") !== data) throw new Error("Rebuild " + dest + " with --write");
}
console.log(rows.length, "public page IDs,", aliases.size, "cross-namespace and file aliases");
