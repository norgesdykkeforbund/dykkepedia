/**
 * The database for everything visitors write: page versions, votes,
 * comments, check-ins with their photos, and pictures uploaded into pages.
 *
 * `EDITS_DATABASE_URL`, else `TURSO_DATABASE_URL` (production, the same
 * database as the media), else `data/edits.sqlite` for local work, so
 * running the site locally never writes to the imported database.
 *
 * Tables are created on first use. The schema is read first and only missing
 * tables are created: a build renders pages in several processes at once,
 * and a write from each would lock a local SQLite file.
 */
import { accountsEnabled } from "@/lib/accounts/enabled";
import { createClient, type Client } from "@libsql/client";
import { accountTables } from "@/lib/accounts/schema";

const editsUrl = process.env.EDITS_DATABASE_URL ?? process.env.TURSO_DATABASE_URL ?? "file:data/edits.sqlite";

export const localEdits = editsUrl.startsWith("file:");

/** Saving to a local file on a serverless host would silently lose every write. */
export const writingAvailable = !(process.env.VERCEL && localEdits);

const TABLES: Record<string, string[]> = {
  ...(accountsEnabled ? accountTables : {}),
  revisions: [
    `create table if not exists revisions (
      id integer primary key autoincrement,
      slug text not null,
      parent_id integer,
      raw_text text not null,
      comment text,
      detail_json text not null,
      entry_json text,
      article_json text,
      created_at text not null
    )`,
    "create index if not exists revisions_slug_idx on revisions (slug, id)",
  ],
  votes: [
    `create table if not exists votes (
      slug text not null,
      voter text not null,
      value integer not null,
      updated_at text not null,
      primary key (slug, voter)
    )`,
  ],
  comments: [
    `create table if not exists comments (
      id integer primary key autoincrement,
      slug text not null,
      author text,
      body text not null,
      voter text not null,
      created_at text not null,
      hidden integer not null default 0
    )`,
    "create index if not exists comments_slug_idx on comments (slug, id)",
  ],
  feedback: [
    `create table if not exists feedback (
      id integer primary key autoincrement,
      body text not null,
      email text,
      page text,
      voter text not null,
      created_at text not null,
      handled integer not null default 0
    )`,
  ],
  // A check-in is a comment with dive facts and/or photos (lib/checkins/). One row per comment that has dive facts.
  checkins: [
    `create table if not exists checkins (
      comment_id integer primary key,
      dived_on text not null,
      visibility_m real,
      water_temp_c real,
      depth_m real
    )`,
  ],
  // Photos are uploaded one per request before the comment is posted (comment_id null until then).
  // The bytes come last in the row, so reading the other columns never walks through them.
  checkin_photos: [
    `create table if not exists checkin_photos (
      id integer primary key autoincrement,
      slug text not null,
      comment_id integer,
      position integer not null default 0,
      voter text not null,
      photographer text not null,
      taken_at text,
      gps_kept integer not null default 0,
      hidden integer not null default 0,
      mime text not null,
      width integer not null,
      height integer not null,
      small_width integer not null,
      small_height integer not null,
      size integer not null,
      created_at text not null,
      small blob not null,
      bytes blob not null
    )`,
    "create index if not exists checkin_photos_comment_idx on checkin_photos (comment_id, position)",
    "create index if not exists checkin_photos_slug_idx on checkin_photos (slug, id)",
    "create index if not exists checkin_photos_voter_idx on checkin_photos (voter, created_at)",
    "create index if not exists checkin_photos_created_idx on checkin_photos (created_at)",
  ],
  // Pictures put into a page's text in the editor (lib/page-pictures.ts). Uploaded one per request
  // before the page is saved (revision_id null until a saved version uses it). Bytes last, as above.
  page_pictures: [
    `create table if not exists page_pictures (
      id integer primary key autoincrement,
      slug text not null,
      revision_id integer,
      voter text not null,
      photographer text not null,
      taken_at text,
      gps_kept integer not null default 0,
      hidden integer not null default 0,
      mime text not null,
      width integer not null,
      height integer not null,
      small_width integer not null,
      small_height integer not null,
      size integer not null,
      created_at text not null,
      small blob not null,
      bytes blob not null
    )`,
    "create index if not exists page_pictures_slug_idx on page_pictures (slug, id)",
    "create index if not exists page_pictures_voter_idx on page_pictures (voter, created_at)",
    "create index if not exists page_pictures_created_idx on page_pictures (created_at)",
  ],
};

let client: Client | null = null;
let ready: Promise<void> | null = null;

async function ensureSchema(db: Client) {
  if (localEdits) await db.execute("pragma busy_timeout = 5000");
  const existing = new Set((await db.execute("select name from sqlite_master where type = 'table'")).rows.map((row) => String(row.name)));
  const missing = Object.entries(TABLES).filter(([name]) => !existing.has(name));
  if (missing.length > 0) await db.batch(missing.flatMap(([, statements]) => statements), "write");
}

/** The database, with its tables in place. */
export async function db(): Promise<Client> {
  client ??= createClient({ url: editsUrl, authToken: process.env.EDITS_DATABASE_URL ? process.env.EDITS_AUTH_TOKEN : process.env.TURSO_AUTH_TOKEN });
  ready ??= ensureSchema(client).catch((error) => {
    ready = null;
    throw error;
  });
  await ready;
  return client;
}
