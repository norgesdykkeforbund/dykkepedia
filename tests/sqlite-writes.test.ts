// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

process.env.EDITS_DATABASE_URL = "file:" + join(mkdtempSync(join(tmpdir(), "dk-writes-")), "edits.sqlite");
const { db } = await import("@/lib/db");
const { saveRevision, StaleEditError } = await import("@/lib/revisions");
const { newDoc } = await import("@/lib/doc/page-doc");
const { addComment, setVote } = await import("@/lib/community");
const editors = Array.from({ length: 16 }, (_, i) => "Editor " + i);
const save = (slug: string, parentId: number | null = null) =>
  saveRevision({ slug, doc: newDoc("article", slug), parentId, comment: null });

it("saves concurrent edits, votes and check-ins without losing the connection timeout", async () => {
  await Promise.all(editors.flatMap(editor => [
    save(editor),
    setVote("Spring", editor, 1),
    addComment("Spring", editor, editor, "Kommentar", {
      checkin: { divedOn: "2026-01-01", depth: 8, visibility: null, waterTemp: null },
    }),
  ]));
  const client = await db();
  expect((await client.execute("pragma busy_timeout")).rows[0].timeout).toBe(5000);
  for (const sql of [
    "select count(*) as n from revisions where slug like 'Editor %'",
    "select count(*) as n from votes where slug = 'Spring'",
    "select count(*) as n from comments join checkins on comments.id = checkins.comment_id where slug = 'Spring'",
  ]) expect((await client.execute(sql)).rows[0].n).toBe(editors.length);
});

it("accepts one of several edits based on the same revision and reports the winner to every other editor", async () => {
  const original = await save("Overlap");
  const results = await Promise.allSettled(editors.map(() => save("Overlap", original.id)));
  const saved = results.filter(result => result.status === "fulfilled");
  expect(saved).toHaveLength(1);
  for (const result of results) {
    if (result.status === "fulfilled") continue;
    expect(result.reason).toBeInstanceOf(StaleEditError);
    expect(result.reason.latestId).toBe(saved[0].value.id);
  }
  expect((await (await db()).execute("select id from revisions where slug = 'Overlap'")).rows).toHaveLength(2);
});

it("rolls back failed and declined writes and lets the next operation proceed", async () => {
  const client = await db();
  const aborted = client.write(async tx => {
    await tx.execute("insert into votes values ('Rollback', 'aborted', 1, '2026-01-01')");
    throw new Error("abort");
  });
  const declined = client.write(async tx => {
    await tx.execute("insert into votes values ('Rollback', 'declined', 1, '2026-01-01')");
    return false;
  });
  await Promise.all([expect(aborted).rejects.toThrow("abort"), expect(declined).resolves.toBe(false), setVote("Rollback", "allowed", 1)]);
  const saved = await client.execute("select voter from votes where slug = 'Rollback'");
  expect(saved.rows.map(row => row.voter)).toEqual(["allowed"]);
  expect((await client.execute("pragma quick_check")).rows[0].quick_check).toBe("ok");
});
