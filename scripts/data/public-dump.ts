/**
 * The public data dump: one SQLite file with what the site keeps in its
 * database and shows to anyone, published on the code repository's releases
 * (`data-<date>`) so the site can be run, studied or continued with its
 * pictures. Text is in `content/` in git already.
 *
 *   bun scripts/data/public-dump.ts [--archive data/dykkepedia.sqlite] [--out data/public/dykkepedia-data-<date>.sqlite]
 *
 * Sources: the pictures of the earlier version (`media_files`) from the
 * archive database on disk, which holds the same files as production; the
 * tables visitors write to from EDITS_DATABASE_URL and EDITS_AUTH_TOKEN,
 * else TURSO_DATABASE_URL and TURSO_AUTH_TOKEN, else data/edits.sqlite.
 * Use a read-only token for Turso: `turso db tokens create dykkepedia -r -e 1d`.
 * Choose an unused output path so this cannot overwrite a source or backup.
 *
 * In it, with the site's own table layout:
 * - `media_files`: every picture of the earlier version, without its camera
 *   metadata (lib/upload/strip-metadata.ts); a file that can't be read is
 *   left out and listed in `about`. Only capture dates already published in
 *   the picture index are copied into taken_at.
 * - `revisions`: every version saved on the site, as page histories show.
 * - `votes`: each vote with its visitor id replaced by a number used once.
 * - `comments`, `checkins`: what is shown; hidden comments are left out.
 * - `page_pictures`, `checkin_photos`: pictures saved in a page version or
 *   shown with a comment, not hidden. Strip embedded metadata on export.
 * - `about`: when and from what the file was made, licences, what was left out.
 *
 * Never in it: account tables (including claims and recovery material),
 * visitor ids (the cookie that lets a visitor delete their own
 * comment), feedback (`feedback`: messages to the maintainers, with e-mail
 * addresses), hidden comments and pictures, pictures still waiting for a save,
 * and the archive's import tables (`pages`, `categories`, `page_images`: the
 * old wikitext, signatures with IP addresses included; `content/` has the
 * pages). IP addresses are never stored at all.
 */
import files from "@/content/archive/files.json";
import { Database } from "bun:sqlite";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type InValue } from "@libsql/client/http";
import { editsConfig, localEdits } from "@/lib/edits-config";
import { SITE_LICENCE } from "@/lib/licence";
import { stripMetadata } from "@/lib/upload/strip-metadata";

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const today = new Date().toISOString().slice(0, 10);
const archivePath = option("--archive", "data/dykkepedia.sqlite");
const outPath = option("--out", `data/public/dykkepedia-data-${today}.sqlite`);

const VISITOR_TABLES = ["revisions", "votes", "comments", "checkins", "checkin_photos", "page_pictures"] as const;
// Stop before creating a release if someone adds private state to a public
// table. A table allowlist alone does not protect against a new column.
const photoColumns = ["id", "slug", "voter", "photographer", "taken_at", "gps_kept", "hidden", "mime", "width", "height", "small_width", "small_height", "size", "created_at", "small", "bytes"];
const reviewedColumns: Record<(typeof VISITOR_TABLES)[number], string[]> = {
  revisions: ["id", "slug", "parent_id", "raw_text", "comment", "detail_json", "entry_json", "article_json", "created_at"],
  votes: ["slug", "voter", "value", "updated_at"],
  comments: ["id", "slug", "author", "body", "voter", "created_at", "hidden"],
  checkins: ["comment_id", "dived_on", "visibility_m", "water_temp_c", "depth_m"],
  checkin_photos: [...photoColumns, "comment_id", "position"],
  page_pictures: [...photoColumns, "revision_id"],
};
const REMOVED = "";

let local: Database | undefined;
if (localEdits) {
  const { url } = editsConfig;
  const file = url.startsWith("file:/") ? fileURLToPath(url) : decodeURIComponent(url.slice("file:".length));
  if (!fs.existsSync(file)) throw new Error("Missing edits database. Check EDITS_DATABASE_URL.");
  local = new Database(file, { readonly: true });
  local.exec("pragma trusted_schema=off; pragma busy_timeout=5000");
}
const visitors = local ? undefined : createClient(editsConfig);
const archive = new Database(archivePath, { readonly: true });

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.closeSync(fs.openSync(outPath, "wx", 0o600));
const out = new Database(outPath);
out.exec("pragma journal_mode = off; pragma synchronous = off");

/** The CREATE statements of `table` and its indexes, as the source has them. */
async function schemaOf(table: string): Promise<string[]> {
  const rows = await rowsOf(`select sql from sqlite_master where tbl_name = '${table}' and type in ('table','index') and sql is not null order by type desc`);
  return rows.map(row => String(row.sql));
}

async function rowsOf(sql: string) {
  if (local) return local.query(sql).all() as Record<string, InValue>[];
  return (await visitors!.execute(sql)).rows.map((row) => ({ ...row }) as Record<string, InValue>);
}

function insert(table: string, rows: Record<string, InValue>[]) {
  if (rows.length === 0) return;
  const columns = Object.keys(rows[0]);
  const statement = out.prepare(`insert into ${table} (${columns.join(", ")}) values (${columns.map(() => "?").join(", ")})`);
  const write = out.transaction((items: Record<string, InValue>[]) => {
    for (const item of items) statement.run(...columns.map((column) => toSqlite(item[column])));
  });
  write(rows);
}

function toSqlite(value: InValue | undefined): string | number | Uint8Array | null {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (value instanceof Uint8Array) return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  return value ?? null;
}

// Pictures of the earlier version ------------------------------------------------------
for (const sql of archive.query("select sql from sqlite_master where tbl_name = 'media_files' and sql is not null order by type desc").all() as { sql: string }[]) {
  out.exec(sql.sql);
}
const leftOut: string[] = [];
let kept = 0;
let before = 0;
let after = 0;
if (!out.query("select 1 from pragma_table_info('media_files') where name='taken_at'").get()) out.exec("alter table media_files add column taken_at text");
const publicDates: Record<string, { taken?: string; places: unknown[] }> = files;
const addPicture = out.prepare("insert into media_files (id, filename_norm, filename, path, content, taken_at) values (?, ?, ?, ?, ?, ?)");
const pictures = archive.query("select id, filename_norm, filename, path, content from media_files order by id").iterate() as IterableIterator<{
  id: number;
  filename_norm: string;
  filename: string;
  path: string;
  content: Uint8Array;
}>;
out.exec("begin");
for (const picture of pictures) {
  const stripped = stripMetadata(picture.content);
  if (!stripped) {
    leftOut.push(picture.path);
    continue;
  }
  addPicture.run(picture.id, picture.filename_norm, picture.filename, picture.path, stripped, publicDates[picture.path]?.taken ?? null);
  kept += 1;
  before += picture.content.length;
  after += stripped.length;
}
out.exec("commit");

// What visitors wrote ----------------------------------------------------------------------
// Check columns and read visitor rows within one short local snapshot.
if (local) local.exec("begin");
const present = new Set((await rowsOf("select name from sqlite_master where type = 'table'")).map((row) => String(row.name)));
if (!present.has("revisions")) throw new Error("Missing revisions table. Check the source database.");
const selectedColumns = new Map<string, string>();
for (const table of VISITOR_TABLES) {
  if (!present.has(table)) continue;
  const columns = await rowsOf(`pragma table_xinfo(${table})`);
  if (!columns.length || columns.some(row => !reviewedColumns[table].includes(String(row.name)))) {
    throw new Error("Review the export columns for " + table + " before publishing.");
  }
  selectedColumns.set(table, columns.map(row => row.name).join(","));
}
for (const table of VISITOR_TABLES) {
  if (!present.has(table)) continue;
  for (const sql of await schemaOf(table)) out.exec(sql);
}
const counts: Record<string, number> = {};
const copy = async (table: (typeof VISITOR_TABLES)[number], clause: string, clean: (row: Record<string, InValue>, index: number) => Record<string, InValue> = (row) => row) => {
  const columns = selectedColumns.get(table);
  if (!columns) return;
  const rows = (await rowsOf(`select ${columns} from ${table} ${clause}`)).map(clean);
  insert(table, rows);
  counts[table] = rows.length;
};
function publicPhoto(row: Record<string, InValue>) {
  for (const key of ["bytes", "small"]) {
    if (!(key in row)) continue;
    const bytes = toSqlite(row[key]);
    const stripped = bytes instanceof Uint8Array && stripMetadata(bytes);
    if (!stripped) throw new Error("Unable to strip uploaded picture metadata");
    row[key] = stripped;
  }
  if ("size" in row && row.bytes instanceof Uint8Array) row.size = row.bytes.byteLength + (row.small instanceof Uint8Array ? row.small.byteLength : 0);
  if ("gps_kept" in row) row.gps_kept = 0;
  return { ...row, voter: REMOVED };
}
const shownComments = "select id from comments where hidden = 0";
await copy("revisions", "order by id");
await copy("votes", "order by slug, updated_at", (row, index) => ({ ...row, voter: `fjernet-${index + 1}` }));
await copy("comments", "where hidden = 0 order by id", (row) => ({ ...row, voter: REMOVED }));
await copy("checkins", `where comment_id in (${shownComments}) order by comment_id`);
await copy("checkin_photos", `where hidden = 0 and comment_id in (${shownComments}) order by id`, publicPhoto);
await copy("page_pictures", "where hidden = 0 and revision_id in (select id from revisions) order by id", publicPhoto);

local?.exec("commit");

// About ---------------------------------------------------------------------------------------
const commit = process.env.DUMP_EXPORTER_SHA ?? (() => {
  try {
    return execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
})();
out.exec("create table about (key text primary key, value text not null)");
const about: [string, string][] = [
  ["made", new Date().toISOString()],
  ["made_by", `scripts/data/public-dump.ts at ${commit}`],
  ["source", localEdits ? "local SQLite" : "remote database"],
  ["licence", `${SITE_LICENCE.short} (${SITE_LICENCE.url}) for text and pictures, unless a page or picture states other terms; credit «Dykkepedia og bidragsyterne». The name and logo are not licensed (NOTICE.md).`],
  ["pictures", `${kept} of ${kept + leftOut.length} pictures of the earlier version, camera metadata removed (${before} bytes before, ${after} after); the pixels are unchanged.`],
  ["pictures_left_out", leftOut.length ? leftOut.join("\n") : "none"],
  ["rows", JSON.stringify(counts)],
  [
    "not_included",
    "Account tables, visitor ids (replaced: '' or fjernet-<n>), feedback to the maintainers, hidden comments and pictures, pictures not yet saved, and the archive's import tables (content/ in git has the pages). IP addresses are never stored.",
  ],
];
const addAbout = out.prepare("insert into about (key, value) values (?, ?)");
for (const [key, value] of about) addAbout.run(key, value);

out.exec("vacuum");
if (out.query("pragma integrity_check").values().flat().join() !== "ok") throw new Error("Public database integrity check failed");
out.close();
archive.close();
local?.close();
visitors?.close();

console.log(`${outPath}: ${kept} pictures (${leftOut.length} left out${leftOut.length ? `: ${leftOut.join(", ")}` : ""}), ${(before / 1e6).toFixed(1)} → ${(after / 1e6).toFixed(1)} MB`);
console.log(`rows: ${JSON.stringify(counts)}`);
