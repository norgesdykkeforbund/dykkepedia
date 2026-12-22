/**
 * Populate media_files.taken_at from the EXIF/XMP dates extracted by
 * scripts/wiki/build-files.ts. Works even when media bytes are scrubbed.
 * MEDIA_URL=file:/path/to/media.sqlite bun scripts/data/capture-dates.ts [--apply]
 * For Turso supply MEDIA_URL=libsql://… and MEDIA_TOKEN.
 */
import { createClient, type InStatement } from "@libsql/client";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseExifDate } from "@/lib/exif";
import files from "@/content/archive/files.json";

const url = process.env.MEDIA_URL;
const args = process.argv.slice(2);
if (!url || args.length > 1 || (args.length && args[0] !== "--apply")) throw new Error("Set MEDIA_URL and optionally pass --apply");
if (url.startsWith("file:") && (!url.startsWith("file:/") || !existsSync(fileURLToPath(url)))) throw new Error("Missing media database. Use an absolute file URL.");
const apply = args.includes("--apply");
const db = createClient({ url, authToken: process.env.MEDIA_TOKEN });
try {
  const columns = (await db.execute("pragma table_info(media_files)")).rows.map(row => row.name);
  if (!columns.includes("path")) throw new Error("Missing media_files.path");
  const migrate = !columns.includes("taken_at");
  const rows = (await db.execute(`select path, ${migrate ? "null" : "taken_at"} as taken_at from media_files where path like 'images/%'`)).rows;
  const current = new Map(rows.map(row => [String(row.path), row.taken_at]));
  const changes: InStatement[] = [];
  let missing = 0;
  let conflicts = 0;
  let existing = 0;
  for (const [path, facts] of Object.entries(files)) {
    if (!("taken" in facts)) continue;
    if (parseExifDate(facts.taken) !== facts.taken) throw new Error("Invalid archive date for " + path);
    if (!current.has(path)) missing++;
    else if (current.get(path) === facts.taken) existing++;
    else if (current.get(path) !== null) conflicts++;
    else changes.push({ sql: "update media_files set taken_at=? where path=? and taken_at is null", args: [facts.taken, path] });
  }
  console.log({ apply, originals: rows.length, addColumn: migrate, fill: changes.length, existing, missing, conflicts });
  if (conflicts) throw new Error("Review conflicting dates before applying");
  if (apply) {
    if (migrate) await db.execute("alter table media_files add column taken_at text");
    // Bounded, retryable write batches. Avoid holding the writer across network trips.
    for (let i = 0; i < changes.length; i += 100) await db.batch(changes.slice(i, i + 100), "write");
    console.log("Run again without --apply to verify.");
  }
} finally {
  db.close();
}
