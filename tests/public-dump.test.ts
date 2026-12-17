// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { expect, it } from "vitest";
import { accountTables } from "@/lib/accounts/schema";

it("keeps account tables and private data out of a downloadable database", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dk-export-"));
  const source = join(dir, "source.sqlite");
  const output = join(dir, "public.sqlite");
  const url = "file:" + source;
  const db = createClient({ url });
  await db.batch([
    "create table media_files(id integer, filename_norm text, filename text, path text, content blob)",
    "create table revisions(id integer primary key, slug text)",
    "insert into revisions values(1,'Public page')",
    ...Object.values(accountTables).flat(),
    "insert into accounts(id,name,name_key,email,created) values('1','Dykker','dykker','private-marker@example.invalid',1)",
    "insert into credentials values('1','1','private-marker-key',0,1,null)",
    "insert into sessions values('private-marker-session','1','1',1,2)",
    "insert into account_tokens values('private-marker-token','recovery','{}',2)",
    "insert into profile_claims(id,account,slug,evidence,created) values('1','1','Bruker:Test','private-marker-evidence',1)",
    "insert into revision_authors values(1,'1')",
  ], "write");
  db.close();
  execFileSync("bun", ["scripts/data/public-dump.ts", "--archive", source, "--out", output], {
    env: { ...process.env, TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: "" },
  });
  const dump = createClient({ url: "file:" + output });
  try {
    const names = (await dump.execute("select name from sqlite_master where type='table' order by name")).rows.map(row => row.name);
    expect(names).toEqual(["about", "media_files", "revisions"]);
    expect((await dump.execute("select slug from revisions")).rows[0].slug).toBe("Public page");
    expect(readFileSync(output).includes("private-marker")).toBe(false);
  } finally {
    dump.close();
  }
});
