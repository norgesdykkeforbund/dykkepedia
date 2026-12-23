// Run in the timer's timezone. No network or real mail.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sendDigests } from "../accounts/digest";

const root = mkdtempSync(join(tmpdir(), "dk-digest-"));
try {
  const file = join(root, "edits.sqlite");
  process.env.EDITS_DATABASE_URL = "file:" + file;
  process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED = "true";
  const previous = new Database(file);
  // Simulate the earlier schema so the real migration runs.
  previous.exec(`create table accounts(id text primary key, role text, email text);
    insert into accounts values ('disabled','admin','off@example.invalid')`);
  previous.close();
  await (await import("@/lib/db")).db();
  const db = new Database(file);
  const since = Date.parse("2026-03-27T09:00:00Z");
  const created = "2026-03-28T20:00:00.000Z";
  const sunday = new Date("2026-03-29T06:00:00Z");
  const monday = new Date("2026-03-30T06:00:00Z");
  assert.equal(sunday.getHours(), 8);
  db.exec(`
    insert into accounts values ('daily','admin','daily@example.invalid','daily',${since}),
      ('weekly','admin','weekly@example.invalid','weekly',${since}),
      ('member','member','member@example.invalid','daily',${since}),
      ('nomail','admin',null,'daily',${since});
    insert into feedback(body,voter,created_at,handled) values
      ('private','x','${created}',0), ('done','x','${created}',1), ('older','x','2026-03-01',0);
    insert into comments(slug,voter,body,created_at,hidden) values
      ('Spring','x','private','${created}',0), ('Spring','x','hidden','${created}',1);
    insert into profile_claims(id,account,slug,evidence,created) values ('1','member','A','private',${Date.parse(created)});
    insert into page_pictures(slug,voter,photographer,mime,width,height,small_width,small_height,size,created_at,small,bytes)
      values ('Spring','x','private','image/jpeg',1,1,1,1,3,'${created}',x'ff00',x'ff0012');
  `);
  const recipients: string[] = [];
  const send = async (to: string, subject: string, text: string, key?: string) => {
    assert.ok(key);
    assert(!text.includes("private"));
    assert.equal(text.match(/: 1\n/g)?.length, 4);
    assert(text.includes("https://dykkepedia.com/moderering"));
    recipients.push(to);
  };
  assert.equal((await sendDigests(db, sunday, async () => { throw Error("offline"); })).failed, 1);
  assert.equal((await sendDigests(db, sunday, send)).sent, 1);
  assert.equal((await sendDigests(db, sunday, send)).sent, 0);
  assert.equal((await sendDigests(db, monday, send)).sent, 1);
  assert.deepEqual(recipients, ["daily@example.invalid", "weekly@example.invalid"]);
  db.exec("update accounts set digest_frequency=null, digest_since=null");
  db.close();
  if (process.argv[2]) {
    // A development bundle would skip sending even on the production timer.
    execFileSync("bun", [process.argv[2]], {
      env: { PATH: process.env.PATH, EDITS_DATABASE_URL: "file:" + file, TZ: "Europe/Oslo",
        NODE_ENV: "production", DYKKEPEDIA_ORIGIN: "https://dykkepedia.com" },
    });
  }
  console.log("Digest migration, permissions, retries, quiet days and DST passed.");
} finally {
  rmSync(root, { recursive: true, force: true });
}
