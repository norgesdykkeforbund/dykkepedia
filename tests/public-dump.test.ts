// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { expect, it } from "vitest";
import { exifDateTaken } from "@/lib/exif";
import { accountTables } from "@/lib/accounts/schema";

it("keeps account tables and private data out of a downloadable database", async ({ onTestFinished }) => {
  const dir = mkdtempSync(join(tmpdir(), "dk-export-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const source = join(dir, "source.sqlite");
  const output = join(dir, "public.sqlite");
  const url = "file:" + source;
  const db = createClient({ url });
  await db.batch([
    "create table media_files(id integer, filename_norm text, filename text, path text, content blob)",
    "create table revisions(id integer primary key, slug text)",
    "insert into revisions values(1,'Public page')",
    "create table feedback(id integer primary key, email text)",
    "insert into feedback values(1,'private-marker-feedback@example.invalid')",
    "create table comments(id integer primary key, body text, hidden integer, voter text)",
    "insert into comments values(1,'Public comment',0,'private-marker-visitor'), (2,'private-marker-hidden',1,'v')",
    "create table checkin_photos(id integer primary key, comment_id integer, hidden integer, voter text, bytes blob)",
    "insert into checkin_photos values(1,1,0,'private-marker-visitor','shown'), (2,2,0,'v','private-marker-hidden'), (3,null,0,'v','private-marker-unsaved')",
    "create table page_pictures(id integer primary key, revision_id integer, hidden integer, voter text, bytes blob)",
    "insert into page_pictures values(1,1,0,'private-marker-visitor','shown'), (2,1,1,'v','private-marker-hidden'), (3,null,0,'v','private-marker-unsaved'), (4,42,0,'v','private-marker-orphan')",
    ...Object.values(accountTables).flat(),
    "insert into accounts(id,name,name_key,email,created) values('1','Dykker','dykker','private-marker@example.invalid',1)",
    "insert into credentials values('1','1','private-marker-key',0,1,null)",
    "insert into sessions values('private-marker-session','1','1',1,2)",
    "insert into account_tokens values('private-marker-invite','invite','{}',2)",
    "insert into account_tokens values('private-marker-token','recovery','{}',2)",
    "insert into profile_claims(id,account,slug,evidence,created) values('1','1','Bruker:Test','private-marker-evidence',1)",
    "insert into revision_authors values(1,'1')",
  ], "write");
  const image = readFileSync(join(__dirname, "fixtures/iphone-o6-gps.jpg"));
  for (const table of ["checkin_photos", "page_pictures"]) {
    await db.execute({ sql: "update " + table + " set bytes=? where id=1", args: [image] });
  }
  db.close();
  // A downloaded media file can also hold an older snapshot of revisions.
  const media = join(dir, "media.sqlite");
  const archive = createClient({ url: "file:" + media });
  await archive.batch([
    "create table media_files(id integer, filename_norm text, filename text, path text, content blob)",
    "create table revisions(id integer primary key, slug text)",
    "insert into revisions values(1,'Outdated snapshot')",
  ], "write");
  await archive.execute({ sql: "insert into media_files values(1,'test','test',?,?)", args: ["images/0/02/Flytebrygge,_Angvik.jpg", image] });
  archive.close();
  const env = { ...process.env, TURSO_DATABASE_URL: "file:" + media, TURSO_AUTH_TOKEN: "", EDITS_DATABASE_URL: url, EDITS_AUTH_TOKEN: "" };
  const exportTo = (destination: string) => execFileSync("bun", ["scripts/data/public-dump.ts", "--archive", media, "--out", destination], {
    env, stdio: "pipe",
  });
  exportTo(output);
  const dump = createClient({ url: "file:" + output });
  try {
    const names = (await dump.execute("select name from sqlite_master where type='table' order by name")).rows.map(row => row.name);
    expect(names).toEqual(["about", "checkin_photos", "comments", "media_files", "page_pictures", "revisions"]);
    for (const table of ["checkin_photos", "comments", "page_pictures"]) {
      const result = await dump.execute("select id,voter from " + table);
      expect(result.rows.map(row => [row.id, row.voter])).toEqual([[1, ""]]);
    }
    expect((await dump.execute("select taken_at from media_files")).rows[0].taken_at).toBe("2014-02-18T15:01:22");
    for (const table of ["checkin_photos", "page_pictures"]) {
      const photo = (await dump.execute("select bytes from " + table)).rows[0];
      expect(exifDateTaken(new Uint8Array(photo.bytes as ArrayBuffer))).toBeNull();
    }
    expect((await dump.execute("select slug from revisions")).rows[0].slug).toBe("Public page");
    expect(readFileSync(output).includes("private-marker")).toBe(false);
    expect(readFileSync(output).includes(dir)).toBe(false);
  } finally {
    dump.close();
  }
  expect(() => exportTo(output)).toThrow(/EEXIST/);
  expect(() => exportTo(source)).toThrow(/EEXIST/);
  const changed = createClient({ url });
  await changed.execute("alter table revisions add column private_contact text");
  changed.close();
  const sharedEnv: NodeJS.ProcessEnv = { ...process.env, TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: "" };
  delete sharedEnv.EDITS_DATABASE_URL;
  expect(() => execFileSync("bun", ["scripts/data/public-dump.ts", "--archive", source, "--out", join(dir, "second.sqlite")], {
    env: sharedEnv,
    stdio: "pipe",
  })).toThrow(/Review the export columns for revisions/);
});
