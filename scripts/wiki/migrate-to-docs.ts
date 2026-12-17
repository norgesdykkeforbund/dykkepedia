/**
 * Turns the pages build-content.ts wrote ($WIKI_OUT/pages.json) into page
 * documents ($WIKI_OUT/docs.json), the format of content/docs.json.
 * Restored from commit 47b4830^.
 */
import fs from "node:fs";
import path from "node:path";
import type { EntryDetail } from "@/lib/content/types";
import { importDoc } from "./lib/import-doc";
import type { PageDoc } from "@/lib/doc/page-doc";

const CONTENT = process.env.WIKI_OUT;
if (!CONTENT) throw new Error("Set WIKI_OUT to the folder build-content.ts wrote to.");
const pages = JSON.parse(fs.readFileSync(path.join(CONTENT, "pages.json"), "utf8")) as Record<string, EntryDetail>;
const docs: Record<string, { updatedAt: string | null; doc: PageDoc }> = {};
for (const [slug, detail] of Object.entries(pages).sort(([a], [b]) => a.localeCompare(b))) docs[slug] = { updatedAt: detail.updatedAt, doc: importDoc(detail, { keepNamedHeadings: true }) };
// One page per line keeps diffs reviewable.
const lines = Object.entries(docs).map(([slug, record]) => `${JSON.stringify(slug)}: ${JSON.stringify(record)}`);
fs.writeFileSync(path.join(CONTENT, "docs.json"), `{\n${lines.join(",\n")}\n}\n`);
console.log(`${Object.keys(docs).length} pages written to content/docs.json`);
