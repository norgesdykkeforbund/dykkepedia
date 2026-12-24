/**
 * Apply the owner's curated corrections (scripts/wiki/lib/hand-fixes.ts) to
 * content/docs.json directly: a transparent data fix, no revision saved, so
 * nothing appears in a page's history. Idempotent — every fix is guarded by
 * exact text, so re-running changes nothing.
 *
 *   bun scripts/wiki/apply-hand-fixes.ts           apply and report
 *
 * Afterwards, `bun scripts/wiki/reconvert.ts` must report zero changed pages:
 * it re-applies the same fixes to fresh converter output before comparing.
 */
import fs from "node:fs";
import path from "node:path";
import type { PageDoc } from "@/lib/doc/page-doc";
import { HAND_FIXES } from "./lib/hand-fixes";

const FILE = path.join(process.cwd(), "content", "docs.json");

type DocRecord = { updatedAt: string | null; doc: PageDoc };

const lines = fs.readFileSync(FILE, "utf8").split("\n");
const changed: string[] = [];

for (const [slug, fix] of Object.entries(HAND_FIXES)) {
  const index = lines.findIndex((line) => line.startsWith(`${JSON.stringify(slug)}: `));
  if (index < 0) {
    console.warn(`${slug}: no line in content/docs.json, skipped`);
    continue;
  }
  const line = lines[index];
  const comma = line.endsWith(",") ? "," : "";
  const prefix = `${JSON.stringify(slug)}: `;
  const record = JSON.parse(line.slice(prefix.length, line.length - comma.length)) as DocRecord;
  const before = JSON.stringify(record);
  fix(record.doc);
  if (JSON.stringify(record) === before) continue;
  lines[index] = `${prefix}${JSON.stringify(record)}${comma}`;
  changed.push(slug);
}

if (changed.length > 0) fs.writeFileSync(FILE, lines.join("\n"));
console.log(changed.length > 0 ? `applied to ${changed.length} pages: ${changed.join(", ")}` : "nothing to apply — all fixes already in place");
