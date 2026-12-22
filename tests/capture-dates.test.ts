// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { expect, it } from "vitest";

it("previews and backfills capture times once, preserving originals and rejecting conflicts", async ({ onTestFinished }) => {
  const dir = mkdtempSync(join(tmpdir(), "dk-dates-"));
  const url = "file:" + join(dir, "media.sqlite");
  const db = createClient({ url });
  onTestFinished(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const run = (...args: string[]) => execFileSync("bun", ["scripts/data/capture-dates.ts", ...args], {
    env: { ...process.env, MEDIA_URL: url, MEDIA_TOKEN: "" }, encoding: "utf8", stdio: "pipe",
  });
  await db.batch([
    "create table media_files(path text primary key, content blob)",
    "insert into media_files values('images/0/02/Flytebrygge,_Angvik.jpg',x'12'),('images/unknown',x'34'),('display/images/0/02/Flytebrygge,_Angvik.jpg',x'56')",
  ]);
  expect(run()).toContain("fill: 1");
  expect((await db.execute("pragma table_info(media_files)")).rows).toHaveLength(2);
  run("--apply");
  expect(run("--apply")).toContain("fill: 0");
  const rows = (await db.execute("select taken_at,hex(content) as bytes from media_files order by rowid")).rows;
  expect(rows.map(row => [row.taken_at, row.bytes])).toEqual([["2014-02-18T15:01:22", "12"], [null, "34"], [null, "56"]]);
  await db.execute("update media_files set taken_at='2000-01-01' where rowid=1");
  expect(() => run("--apply")).toThrow(/conflicting dates/);
  expect((await db.execute("select taken_at from media_files where rowid=1")).rows[0].taken_at).toBe("2000-01-01");
});
