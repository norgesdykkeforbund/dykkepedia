/** Exercise the private operator CLI with generated keys and disposable data only. */
import { Database } from "bun:sqlite";
import { createClient } from "@libsql/client";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { snapshotTurso } from "../data/private-backup";

const root = mkdtempSync(join(tmpdir(), "dykkepedia-backup-"));
const path = (file: string) => join(root, file);
const input = path("source.sqlite");
const backup = path("snapshot.sqlite.age");
const recipients = path("recipients");
const run = (...args: string[]) => execFileSync("bun", ["scripts/data/private-backup.ts", ...args], { stdio: "pipe" });

try {
  process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED = "true";
  process.env.EDITS_DATABASE_URL = "file:" + input;
  const { db } = await import("@/lib/db");
  await db();
  const source = new Database(input);
  // Leave recent commits in the WAL to catch raw file copies.
  source.exec(`pragma journal_mode=wal; pragma wal_autocheckpoint=0;
    insert into accounts(id,name,name_key,role,created) values ('a','Test','test','admin',0);
    insert into credentials values ('key','a','test',0,0,null);
    insert into sessions values ('temporary-session','a','key',0,9999);
    insert into account_tokens values ('temporary-code','invite','{}',9999);
    insert into feedback(body,voter,created_at) values ('private message','test','2026-12-17');
    update sqlite_sequence set seq=87 where name='feedback';
    insert into comments(slug,body,voter,created_at,hidden) values ('Spring','test','a','2026-12-17',1);
    insert into checkin_photos(slug,comment_id,voter,photographer,mime,width,height,small_width,small_height,size,created_at,small,bytes)
      values ('Spring',1,'a','Test','image/jpeg',1,1,1,1,3,'2026-12-17',x'ff00',x'ff0012');`);
  for (let i = 0; i < 130; i++) source.run("insert into votes values ('Spring',?,1,'2026-12-17')", [String(i)]);
  const keys = ["first", "second", "unrelated"].map(path);
  for (const key of keys) execFileSync("age-keygen", ["-o", key], { stdio: "pipe" });
  writeFileSync(recipients, keys.slice(0, 2).map(key => execFileSync("age-keygen", ["-y", key])).join("\n"));
  if (process.platform === "linux" && process.env.CI === "true") {
    // A disposable rclone alias exercises the same upload and read-back as the timer.
    const config = path("rclone.conf");
    writeFileSync(config, `[isolated]\ntype = alias\nremote = ${root}\n`);
    writeFileSync(path("revision"), "a".repeat(40));
    execFileSync("bun", ["build", "--target=bun", "scripts/data/private-backup.ts", "--outfile", path("private-backup.js")]);
    writeFileSync(path("snapshot.sh"), readFileSync("scripts/ops/snapshot.sh"));
    const result = execFileSync("bash", [path("snapshot.sh")], {
      env: {
        NODE_ENV: "test", PATH: process.env.PATH, HOME: root, TMPDIR: root, RCLONE_CONFIG: config,
        BACKUP_REMOTE: "isolated:encrypted", BACKUP_REVISION: path("revision"),
        BACKUP_SOURCE: input, BACKUP_RECIPIENTS: recipients,
      },
      encoding: "utf8",
    });
    const [name] = readdirSync(path("encrypted"));
    assert.match(result, /Verified [0-9a-f]{64}/);
    assert(result.includes(name));
    run("restore", path("encrypted/" + name), path("offsite.sqlite"), keys[0]);
  }
  run("save", input, backup, recipients);
  assert.throws(() => run("save", input, backup, recipients));
  assert.throws(() => run("restore", backup, input, keys[0]));
  const bad = path("bad.sqlite");
  const truncated = path("truncated.sqlite.age");
  writeFileSync(truncated, readFileSync(backup).subarray(0, -1));
  assert.throws(() => run("restore", truncated, bad, keys[0]));
  assert.throws(() => run("restore", backup, bad, keys[2]));
  assert(!existsSync(bad));
  const restored = path("restored.sqlite");
  const second = path("second.sqlite");
  run("restore", backup, restored, keys[0]);
  run("restore", backup, second, keys[1]);
  assert.deepEqual(readFileSync(restored), readFileSync(second));
  const invalid = new Database(second);
  invalid.exec("insert into sqlite_sequence values ('feedback', 12)");
  invalid.close();
  const rejected = path("rejected.sqlite.age");
  assert.throws(() => run("save", second, rejected, recipients), /Duplicate SQLite ID counters/);
  assert.equal(source.query("select count(*) from sessions").values()[0][0], 1);
  assert.equal(source.query("select count(*) from account_tokens").values()[0][0], 1);
  source.exec("create table pages(id integer); create table page_images(page_id integer); create table categories(page_id integer); create table media_files (path text, content blob); insert into media_files values ('test', zeroblob(4096))");
  source.close();
  assert.throws(() => run("save", input, rejected, recipients), /Unexpected table/);
  assert(!existsSync(rejected));
  // Exercise the shared-database path with a local client. No cloud secrets.
  const shared = path("shared.sqlite");
  const client = createClient({ url: "file:" + input, intMode: "bigint" });
  await snapshotTurso(client, shared);
  client.close();
  for (const file of [restored, shared]) {
    const copy = new Database(file, { readonly: true });
    const first = (sql: string) => copy.query(sql).values()[0][0];
    assert.equal(first("pragma integrity_check"), "ok");
    assert.equal(first("select count(*) from sqlite_schema where name in ('media_files','pages','page_images','categories')"), 0);
    assert.equal(first("select count(*) from sessions"), 0);
    assert.equal(first("select count(*) from account_tokens"), 0);
    assert.equal(first("select count(*) from votes"), 130);
    assert.equal(first("select role from accounts"), "admin");
    assert.equal(first("select seq from sqlite_sequence where name='feedback'"), 87);
    assert.equal(first("select body from feedback"), "private message");
    assert.equal(first("select hidden from comments"), 1);
    assert.equal(first("select photographer from checkin_photos"), "Test");
    assert.equal(first("select hex(bytes) from checkin_photos"), "FF0012");
    copy.close();
  }
  assert(!readdirSync(root).some(name => name.startsWith(".private-backup-")));
  console.log("Private backup and restore passed with two recovery keys, WAL writes and an isolated shared database.");
} finally {
  rmSync(root, { recursive: true, force: true });
}
