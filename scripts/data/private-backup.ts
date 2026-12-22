/**
 * Operator CLI for the private edits database. Never publish its output.
 * Usage and recovery checks are in docs/backups.md. No network by default.
 */
import { Database } from "bun:sqlite";
import { closeSync, existsSync, fsyncSync, linkSync, mkdtempSync, openSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { createClient, type Client } from "@libsql/client/http";
import { accountTables } from "@/lib/accounts/schema";

const required = ["revisions", "votes", "comments", "feedback", "checkins", "checkin_photos", "page_pictures"];
const accounts = Object.keys(accountTables);

/** Reject an empty, partial or public database. The large media file is backed up separately. */
function checkTables(names: string[]) {
  const expected = names.some(name => accounts.includes(name)) ? [...required, ...accounts] : required;
  for (const name of expected) if (!names.includes(name)) throw new Error("Missing private table: " + name);
  for (const name of names) if (!expected.includes(name)) throw new Error("Unexpected table in edits database: " + name);
}

function tables(db: Database) {
  const names = db.query<{ name: string }, []>("select name from sqlite_schema where type='table' and name not glob 'sqlite_*'").all().map(row => row.name);
  checkTables(names);
  return names;
}

function snapshot(source: string, file: string) {
  const live = new Database(source, { readonly: true });
  try {
    live.exec("pragma trusted_schema=off; pragma busy_timeout=5000");
    tables(live);
    live.prepare("vacuum into ?").run(file);
  } finally {
    live.close();
  }
  // Only the newly created private snapshot is writable. No session,
  // invitation, challenge or recovery code should survive a restore.
  const copy = new Database(file, { readwrite: true });
  try {
    copy.exec("pragma trusted_schema=off; pragma secure_delete=on");
    if (tables(copy).includes("sessions")) copy.exec("delete from sessions; delete from account_tokens");
  } finally {
    copy.close();
  }
}

// Turso also holds the full media archive. Copy just the private tables
// from one read transaction so uploads and their parent revisions agree.
export async function snapshotTurso(client: Client, file: string) {
  closeSync(openSync(file, "wx", 0o600));
  const tx = await client.transaction("read");
  const copy = new Database(file, { readwrite: true });
  try {
    const schema = await tx.execute(`select name, type, sql from sqlite_schema
      where tbl_name not glob 'sqlite_*' and tbl_name not in ('media_files', 'pages', 'categories', 'page_images') and sql is not null
      order by type desc`);
    const names = schema.rows.filter(row => row.type === "table").map(row => String(row.name));
    checkTables(names);
    copy.exec("pragma trusted_schema=off; pragma foreign_keys=off; begin");
    for (const row of schema.rows) {
      if (row.type !== "index" && row.type !== "table") throw new Error("Review unexpected database object");
      copy.prepare(String(row.sql)).run();
    }
    const durable = names.filter(name => name !== "sessions" && name !== "account_tokens");
    const counts = await tx.execute(durable.map(name => `select '${name}' as name, count(*) as n from ${name}`).join(" union all "));
    for (const name of durable) {
      // Keep network responses bounded, especially for uploaded BLOBs.
      const size = name === "checkin_photos" || name === "page_pictures" ? 1 : 64;
      const expected = Number(counts.rows.find(row => row.name === name)?.n);
      let copied = 0;
      let after: bigint | number | undefined;
      while (copied < expected) {
        const where = after === undefined ? "" : "where rowid > ?";
        const result = await tx.execute({
          sql: `select rowid as cursor_id, * from ${name} ${where} order by rowid limit ${size}`,
          args: after === undefined ? [] : [after],
        });
        const insert = copy.prepare(`insert into ${name} values (${result.columns.slice(1).map(() => "?")})`);
        for (const row of result.rows) {
          const values = result.columns.slice(1).map(column => {
            const value = row[column];
            return value instanceof ArrayBuffer ? new Uint8Array(value) : value;
          });
          insert.run(...values);
        }
        if (!result.rows.length) break;
        copied += result.rows.length;
        after = result.rows.at(-1)!.cursor_id as bigint | number;
      }
      if (copied !== expected) throw new Error("Incomplete snapshot of " + name);
    }
    // Preserve high-water marks even when the last upload was removed.
    const sequences = await tx.execute("select name, seq from sqlite_sequence");
    copy.exec("delete from sqlite_sequence");
    for (const row of sequences.rows) {
      if (names.includes(String(row.name))) copy.run("insert into sqlite_sequence values (?, ?)", [String(row.name), BigInt(String(row.seq))]);
    }
    await tx.commit();
    copy.exec("commit");
  } finally {
    tx.close();
    copy.close();
  }
}

async function remoteSnapshot(file: string) {
  const url = process.env.EDITS_DATABASE_URL;
  const authToken = process.env.EDITS_AUTH_TOKEN;
  if (!url?.startsWith("libsql://") || !authToken) throw new Error("Set EDITS_DATABASE_URL and a read-only EDITS_AUTH_TOKEN");
  const client = createClient({ url, authToken, intMode: "bigint" });
  try {
    await snapshotTurso(client, file);
  } finally {
    client.close();
  }
}

function verify(file: string) {
  const db = new Database(file, { readonly: true });
  try {
    db.exec("pragma trusted_schema=off");
    const names = tables(db);
    const integrity = db.query("pragma integrity_check").values();
    if (integrity.length !== 1 || integrity[0][0] !== "ok" || db.query("pragma foreign_key_check").get()) {
      throw new Error("Invalid SQLite backup");
    }
    if (db.query("select name from sqlite_sequence group by name having count(*) > 1").get()) {
      throw new Error("Duplicate SQLite ID counters");
    }
    if (names.includes("sessions") && db.query("select 1 from sessions union all select 1 from account_tokens limit 1").get()) {
      throw new Error("Refusing a backup with live sessions or tokens");
    }
    return Object.fromEntries(names.map(name => [name, db.query("select count(*) from " + name).values()[0][0]]));
  } finally {
    db.close();
  }
}

function age(args: string[], output: string) {
  const fd = openSync(output, "wx", 0o600);
  try {
    execFileSync("age", args, { stdio: ["ignore", fd, "inherit"] });
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

async function main() {
  const [action, input, destination, key, ...extra] = process.argv.slice(2);
  const save = action === "save";
  if ((!save && action !== "restore") || !input || !key || !destination || extra.length ||
      !destination.endsWith(save ? ".sqlite.age" : ".sqlite") || (!save && !input.endsWith(".sqlite.age"))) {
    throw new Error("Use save EDITS.sqlite|--turso OUTPUT.sqlite.age RECIPIENTS or restore INPUT.sqlite.age NEW.sqlite IDENTITY");
  }
  process.umask(0o077);
  const output = resolve(destination);
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    if (existsSync(output + suffix)) throw new Error("Choose a fresh output path without SQLite sidecars");
  }
  const scratch = mkdtempSync(join(dirname(output), ".private-backup-"));
  const plain = join(scratch, "edits.sqlite");
  const encrypted = plain + ".age";
  try {
    if (save && input === "--turso") await remoteSnapshot(plain);
    else if (save) snapshot(resolve(input), plain);
    else age(["--decrypt", "-i", resolve(key), resolve(input)], plain);
    const counts = verify(plain);
    if (save) age(["--encrypt", "-R", resolve(key), plain], encrypted);
    // Publish only after age exits successfully and the database checks pass.
    // link() fails atomically if another operator used the same name.
    linkSync(save ? encrypted : plain, output);
    console.log(action, "OK", counts);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (import.meta.main) await main();
