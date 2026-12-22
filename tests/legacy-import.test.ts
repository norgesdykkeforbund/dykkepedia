// @vitest-environment node
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";

const run = (input: string, ...args: string[]) =>
  spawnSync("bun", ["scripts/accounts/legacy-import.ts", ...args], { input, encoding: "utf8" });
const hex = (value: string) => Buffer.from(value).toString("hex").toUpperCase();
const row = (name: string, email: string, count = 1, id = 1) => [count, id, hex(name), hex(email), 0].join("\t") + "\n";

it("exports confirmation status but excludes blocked, system, bot and empty-mail accounts", () => {
  const db = new DatabaseSync(":memory:");
  db.function("regexp", (pattern, value) => Number(new RegExp(String(pattern)).test(String(value))));
  db.exec(`
    create table user(user_id integer, user_name text, user_email text, user_email_authenticated text);
    create table user_groups(ug_user integer, ug_group text);
    create table ipblocks(ipb_user integer);
    insert into user values
      (1, 'Dykker', 'test@example.com', '20230102000000'),
      (2, 'Bot', 'test@example.com', '20230102000000'),
      (3, 'Blocked', 'test@example.com', '20230102000000'),
      (4, 'Never', 'test@example.com', null),
      (5, 'Empty', '', '20230102000000'),
      (6, 'Unset', 'test@example.com', ''),
      (7, 'Maintenance script', 'test@example.com', '');
    insert into user_groups values (2,'bot');
    insert into ipblocks values (3);
  `);
  const rows = db.prepare(readFileSync("scripts/accounts/legacy-export.sql", "utf8")).all();
  db.close();
  expect(rows.map(value => Object.values(value))).toEqual([
    [3, 1, hex("Dykker"), hex("test@example.com"), 1],
    [3, 4, hex("Never"), hex("test@example.com"), 0],
    [3, 6, hex("Unset"), hex("test@example.com"), 0],
  ]);
});

it("writes only names and mailbox digests, privately and without overwriting", ({ onTestFinished }) => {
  const dir = mkdtempSync(join(tmpdir(), "dk-legacy-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "private.json");
  const source = row("Dykker Ø", " Test@Example.COM ");
  const result = run(source, "--out", file);
  expect(result.status).toBe(0);
  expect(result.stdout + result.stderr).not.toMatch(/dykker|example/i);
  expect(statSync(file).mode & 0o777).toBe(0o600);
  const saved = JSON.parse(readFileSync(file, "utf8"));
  expect(saved.key).toMatch(/^[0-9a-f]{64}$/);
  const digest = createHmac("sha256", Buffer.from(saved.key, "hex")).update("test@example.com").digest("hex");
  expect(saved).toEqual({ key: saved.key, users: [{ id: 1, name: "Dykker Ø", confirmed: false, digest }] });
  expect(run(source, "--out", file).status).not.toBe(0);
  expect(readdirSync(dir)).toEqual(["private.json"]);
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(saved);
});

it("excludes every ambiguous or invalid identity and refuses truncated or malformed input", () => {
  const source = row("Øy A", "a@example.com", 5) + row("øy_a", "b@example.com", 5, 2) +
    row("CD", "c@example.com", 5, 3) + row("DD", "C@example.com", 5, 4) + row("Admin", "e@example.com", 5, 5);
  expect(JSON.parse(run(source, "--check").stdout)).toMatchObject({ eligible: 2, ambiguous: 2, invalid: 1 });
  for (const input of ["", "1\tFF\t41\n", "1\tAA\tZZ\n", source.slice(0, -1), row("Dykker", "test@example.com", 2)]) {
    expect(run(input, "--check").status).not.toBe(0);
  }
});
