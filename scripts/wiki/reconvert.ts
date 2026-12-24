/**
 * Convert every main page again, from its newest text on the old wiki, and
 * compare the result with content/docs.json (docs/wiki-coverage.md).
 *
 *   bun scripts/wiki/reconvert.ts                         report the pages that would change
 *   bun scripts/wiki/reconvert.ts --apply                 and take them into content/docs.json
 *   bun scripts/wiki/reconvert.ts --site-edited slugs.txt  list these pages when they change
 *
 * For a change to the converter (scripts/wiki/lib): with the converter as it
 * was, this reports no page; after the change, exactly the pages it affects.
 * The text converted is what scripts/wiki/sync.ts brings in: the archive
 * database (data/dykkepedia.sqlite, never changed) with each main page set
 * to its newest revision in data/dykkepedia-com/revisions.jsonl, in a
 * scratch copy.
 *
 * Changes curated by the owner in content/docs.json are made again on the
 * fresh output before comparing (HAND_FIXES, scripts/wiki/lib/hand-fixes.ts,
 * applied to content/docs.json directly by scripts/wiki/apply-hand-fixes.ts),
 * so they are kept. Pages with a
 * revision saved on this site still get the new import as their first
 * version; they are listed, since what readers see is the saved revision.
 */
import { Database } from "bun:sqlite";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { PageDoc } from "@/lib/doc/page-doc";
import { slugifyTitle } from "@/lib/utils";
import { HAND_FIXES } from "./lib/hand-fixes";

const ROOT = process.cwd();
const ARCHIVE = path.join(ROOT, "data", "dykkepedia-com");
const ARCHIVE_DB = path.join(ROOT, "data", "dykkepedia.sqlite");
const CONTENT = path.join(ROOT, "content");
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "wiki-reconvert-"));
process.on("exit", () => fs.rmSync(WORK, { recursive: true, force: true }));

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const editedFile = args.includes("--site-edited") ? args[args.indexOf("--site-edited") + 1] : null;
const siteEdited = new Set(editedFile ? fs.readFileSync(editedFile, "utf8").split("\n").map((line) => line.trim()).filter(Boolean) : []);

type DocRecord = { updatedAt: string | null; doc: PageDoc };

/* A scratch copy of the archive with every main page at its newest text --------- */

type RevisionLine = { revid: number; pageid: number; ns: number; title: string; timestamp: string; text: string | null };
const newest = new Map<number, RevisionLine>();
const revisionsFile = path.join(ARCHIVE, "revisions.jsonl");
if (fs.existsSync(revisionsFile)) {
  for (const line of fs.readFileSync(revisionsFile, "utf8").split("\n")) {
    if (!line) continue;
    const revision = JSON.parse(line) as RevisionLine;
    if (revision.ns !== 0 || revision.text === null) continue;
    const current = newest.get(revision.pageid);
    if (!current || revision.timestamp > current.timestamp || (revision.timestamp === current.timestamp && revision.revid > current.revid)) newest.set(revision.pageid, revision);
  }
} else {
  console.warn("No data/dykkepedia-com/revisions.jsonl: converting the archive database as it is.");
}

const scratchDb = path.join(WORK, "archive.sqlite");
try {
  execFileSync("cp", ["-c", ARCHIVE_DB, scratchDb], { stdio: "ignore" });
} catch {
  fs.copyFileSync(ARCHIVE_DB, scratchDb);
}
const db = new Database(scratchDb);
const redirectTarget = (text: string) => text.match(/^#(?:REDIRECT|OMDIRIGERING)\s*\[\[([^\]|#]+)/i)?.[1]?.trim() ?? null;
const existing = new Map<number, { title: string; raw: string }>();
for (const row of db.query("select id, title, raw_text as raw from pages where namespace = 0").all() as Array<{ id: number; title: string; raw: string }>) existing.set(row.id, row);
const update = db.prepare("update pages set raw_text = ?, updated_at = ?, redirect_title = ? where id = ?");
const insert = db.prepare(
  "insert into pages (id, title, slug, namespace, kind, raw_text, infobox_json, categories_json, content_json, redirect_title, updated_at) values (?, ?, ?, 0, 'unknown', ?, '{}', '[]', '{}', ?, ?)"
);
for (const [pageid, revision] of newest) {
  const row = existing.get(pageid);
  if (!row) insert.run(pageid, revision.title, slugifyTitle(revision.title), revision.text, redirectTarget(revision.text!), revision.timestamp);
  else if (row.title === revision.title && row.raw !== revision.text) update.run(revision.text, revision.timestamp, redirectTarget(revision.text!), pageid);
}
db.close();

/* Convert ---------------------------------------------------------------------------- */

const out = process.env.WIKI_OUT ?? path.join(WORK, "out");
const env = { ...process.env, ARCHIVE_DB: scratchDb, WIKI_OUT: out };
execFileSync("bun", [path.join(import.meta.dirname, "build-content.ts")], { env, stdio: "inherit" });
execFileSync("bun", [path.join(import.meta.dirname, "migrate-to-docs.ts")], { env, stdio: "inherit" });

/* Compare ---------------------------------------------------------------------------- */

const current = JSON.parse(fs.readFileSync(path.join(CONTENT, "docs.json"), "utf8")) as Record<string, DocRecord>;
const fresh = JSON.parse(fs.readFileSync(path.join(out, "docs.json"), "utf8")) as Record<string, DocRecord>;
for (const [slug, fix] of Object.entries(HAND_FIXES)) if (fresh[slug]) fix(fresh[slug].doc);

const changed = Object.keys(fresh).filter((slug) => current[slug] && JSON.stringify(current[slug]) !== JSON.stringify(fresh[slug]));
const onlyFresh = Object.keys(fresh).filter((slug) => !current[slug]);
const onlyCurrent = Object.keys(current).filter((slug) => !fresh[slug]);

if (apply) {
  for (const slug of changed) current[slug] = fresh[slug];
  const lines = Object.entries(current)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([slug, record]) => `${JSON.stringify(slug)}: ${JSON.stringify(record)}`);
  fs.writeFileSync(path.join(CONTENT, "docs.json"), `{\n${lines.join(",\n")}\n}\n`);
}

console.log(
  JSON.stringify(
    {
      changed: changed.length,
      [apply ? "applied" : "wouldChange"]: changed,
      siteEditedChanged: changed.filter((slug) => siteEdited.has(slug)),
      // Neither is taken: a page the converter no longer makes, or makes but content/ lacks, needs a person.
      onlyInFreshOutput: onlyFresh,
      onlyInContent: onlyCurrent,
    },
    null,
    2
  )
);
