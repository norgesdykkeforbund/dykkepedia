/**
 * Compare the current import with the newest archived MediaWiki revision.
 * Dry run by default. --write only changes matching imported bodies, never
 * site revisions, timestamps, page kinds, curated facts or unrelated files.
 */
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { buildPage } from "./lib/content/build-page";
import { siteContext } from "./lib/revision-doc";
import { importDoc } from "./lib/import-doc";
import { bodyKind, docFromDetail } from "@/lib/doc/page-doc";
import type { ImportedPage } from "@/lib/content/load";

const file = "content/docs.json";
const docs: Record<string, ImportedPage> = JSON.parse(fs.readFileSync(file, "utf8"));
const context = siteContext(process.env.ARCHIVE_DB ?? path.resolve("data/dykkepedia.sqlite"), "content");
type Revision = { ns: number; revid: number; title: string; timestamp: string; text: string | null };
const latest = new Map<string, Revision>();
for (const line of fs.readFileSync("data/dykkepedia-com/revisions.jsonl", "utf8").split("\n")) {
  if (!line) continue;
  const row: Revision = JSON.parse(line);
  if (row.ns !== 0) continue;
  const prior = latest.get(row.title);
  if (!prior || prior.timestamp < row.timestamp || (prior.timestamp === row.timestamp && prior.revid < row.revid)) latest.set(row.title, row);
}

const conflicts: string[] = [];
const reordered: string[] = [];
let changed = 0, repeated = 0;
for (const [slug, record] of Object.entries(docs)) {
  const { doc } = record;
  const row = latest.get(doc.title) ?? latest.get(slug.replaceAll("_", " "));
  if (row?.text == null) {
    conflicts.push(slug);
    continue;
  }
  const { detail } = buildPage({ slug, title: doc.title, raw: row.text, updated: row.timestamp }, context);
  const ordered = importDoc(detail);
  const headings = ordered.sections[0].blocks.flatMap(block => block.type === "heading" ? [block.text] : []);
  if (new Set(headings).size < headings.length) repeated++;
  // Compare JSON as persisted. The parser can leave undefined optional fields.
  const persisted = (value: unknown) => JSON.parse(JSON.stringify(value, (key, v) => key === "originalAnchor" ? undefined : v));
  const previous = bodyKind(doc) === "article" ? ordered : docFromDetail(detail, { keepNamedHeadings: true });
  if (doc.kind !== ordered.kind || !isDeepStrictEqual(persisted(doc.sections), persisted(previous.sections)) || !isDeepStrictEqual(persisted(doc.notes), persisted(ordered.notes))) {
    conflicts.push(slug);
    continue;
  }
  const content = (page: typeof doc) => persisted(page.sections.flatMap(section => section.blocks.filter(block => block.type !== "heading")));
  if (!isDeepStrictEqual(content(doc), content(ordered))) reordered.push(slug);
  if (JSON.stringify(doc.sections) !== JSON.stringify(ordered.sections)) {
    record.doc = { ...doc, sections: ordered.sections };
    changed++;
  }
}
console.log({ pages: Object.keys(docs).length, changed, reordered: reordered.length, repeated, conflicts });
if (process.argv.includes("--verbose")) console.log(reordered.join("\n"));
if (conflicts.length) throw new Error("Review incompatible source documents before writing.");
if (process.argv.includes("--write") && changed) {
  const lines = Object.entries(docs).map(([slug, record]) => JSON.stringify(slug) + ": " + JSON.stringify(record));
  fs.writeFileSync(file, "{\n" + lines.join(",\n") + "\n}\n");
}
