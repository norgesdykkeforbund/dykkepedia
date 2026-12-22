/**
 * Copy pictures fetched from the old wiki (data/dykkepedia-com/files/) into a
 * media_files table, so the site can serve them: those content/media.json
 * names whose path the target does not hold yet.
 *
 *   bun scripts/wiki/push-media.ts                  local data/dykkepedia.sqlite
 *   MEDIA_URL=libsql://… MEDIA_TOKEN=… bun scripts/wiki/push-media.ts   Turso
 *
 * Adds rows only; never changes or removes one. The local database is in Git
 * LFS and is not committed after this: the files themselves are kept in the
 * old-wiki release archive (docs/old-wiki-sync.md).
 */
import { createClient } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import { exifDateTaken } from "@/lib/exif";
import { mediaKey } from "@/lib/utils";

const ROOT = process.cwd();
const ARCHIVE = path.join(ROOT, "data", "dykkepedia-com");
const url = process.env.MEDIA_URL ?? `file:${path.join(ROOT, "data", "dykkepedia.sqlite")}`;
const db = createClient({ url, authToken: process.env.MEDIA_TOKEN });

type Image = { name: string; sha1: string; url: string };
const images = JSON.parse(fs.readFileSync(path.join(ARCHIVE, "images.json"), "utf8")) as Image[];
const index = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "media.json"), "utf8")) as Record<string, [string, ...number[]]>;
const files = new Map(fs.readdirSync(path.join(ARCHIVE, "files")).map((name) => [name.replace(/\..*$/, ""), name]));

const columns = (await db.execute("pragma table_info(media_files)")).rows;
if (!columns.some(row => row.name === "taken_at")) throw new Error("Run scripts/data/capture-dates.ts before importing pictures");
let added = 0;
for (const image of images) {
  const file = files.get(image.sha1);
  const entry = index[mediaKey(image.name)];
  if (!file || !entry) continue;
  const mediaPath = entry[0];
  const held = await db.execute({ sql: "select 1 from media_files where path = ? limit 1", args: [mediaPath] });
  if (held.rows.length > 0) continue;
  const bytes = fs.readFileSync(path.join(ARCHIVE, "files", file));
  await db.execute({
    sql: "insert into media_files (filename_norm, filename, path, content, taken_at) values (?, ?, ?, ?, ?)",
    args: [mediaKey(image.name), image.name, mediaPath, bytes, exifDateTaken(bytes)],
  });
  added += 1;
  console.log(`+ ${mediaPath} (${(bytes.length / 1024 / 1024).toFixed(1)} MB)`);
}
console.log(`${added} pictures added to ${url.startsWith("file:") ? "the local database" : "the remote database"}`);
