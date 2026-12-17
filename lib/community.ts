/**
 * Votes and comments on places. For voting and deleting comments a visitor is a
 * random id in a cookie (lib/guards.ts). One vote per visitor and place,
 * up (+1) or down (−1), which can be changed or taken back. Comments are
 * plain text; the writer can delete their own, and the owner can hide any
 * (`/moderering`). On dive sites and wrecks a comment can be a check-in,
 * with dive facts and photos (lib/checkins/). Nothing is rendered into the
 * static pages; the browser fetches it.
 */
import type { CheckinFacts, PublicComment, PublicPhoto } from "@/lib/checkins/rules";
import { attachCheckin, checkinDetails, deleteCheckin, type ModeratedPhoto } from "@/lib/checkins/store";
import { db } from "@/lib/db";

export const MAX_COMMENT_BODY = 2000;
export const MAX_COMMENT_AUTHOR = 60;

export type VoteCounts = { up: number; down: number };
export type { PublicComment };
export type ModeratedComment = {
  id: number;
  slug: string;
  author: string | null;
  body: string;
  createdAt: string;
  hidden: boolean;
  checkin: CheckinFacts | null;
  photos: ModeratedPhoto[];
};

export async function voteCounts(slug: string, voter: string | null): Promise<VoteCounts & { mine: -1 | 0 | 1 }> {
  const client = await db();
  const [counts, mine] = await Promise.all([
    client.execute({ sql: "select sum(value = 1) as up, sum(value = -1) as down from votes where slug = ?", args: [slug] }),
    voter ? client.execute({ sql: "select value from votes where slug = ? and voter = ?", args: [slug, voter] }) : null,
  ]);
  const row = counts.rows[0];
  const value = Number(mine?.rows[0]?.value ?? 0);
  return { up: Number(row?.up ?? 0), down: Number(row?.down ?? 0), mine: value === 1 ? 1 : value === -1 ? -1 : 0 };
}

/** Up, down, or 0 to take the vote back. */
export async function setVote(slug: string, voter: string, value: -1 | 0 | 1) {
  const client = await db();
  if (value === 0) await client.execute({ sql: "delete from votes where slug = ? and voter = ?", args: [slug, voter] });
  else {
    await client.execute({
      sql: "insert into votes (slug, voter, value, updated_at) values (?, ?, ?, ?) on conflict (slug, voter) do update set value = excluded.value, updated_at = excluded.updated_at",
      args: [slug, voter, value, new Date().toISOString()],
    });
  }
}

/** Counts for every place that has votes, for the lists. */
export async function allVoteCounts(): Promise<Record<string, VoteCounts>> {
  const result = await (await db()).execute("select slug, sum(value = 1) as up, sum(value = -1) as down from votes group by slug");
  return Object.fromEntries(result.rows.map((row) => [String(row.slug), { up: Number(row.up ?? 0), down: Number(row.down ?? 0) }]));
}

export async function listComments(slug: string, voter: string | null): Promise<PublicComment[]> {
  const result = await (await db()).execute({
    sql: "select id, author, body, voter, created_at from comments where slug = ? and hidden = 0 order by id limit 500",
    args: [slug],
  });
  const details = await checkinDetails(result.rows.map((row) => Number(row.id)), false);
  return result.rows.flatMap((row) => {
    const id = Number(row.id);
    const comment: PublicComment = {
      id,
      author: (row.author as string | null) ?? null,
      body: String(row.body),
      createdAt: String(row.created_at),
      mine: voter !== null && row.voter === voter,
      checkin: details.checkins.get(id) ?? null,
      photos: (details.photos.get(id) ?? []).map(publicPhoto),
    };
    // A check-in of photos only, all of them hidden, has nothing left to show.
    return comment.body || comment.checkin || comment.photos.length > 0 ? [comment] : [];
  });
}

const publicPhoto = ({ id, width, height, smallWidth, smallHeight, photographer, takenAt }: ModeratedPhoto): PublicPhoto => ({ id, width, height, smallWidth, smallHeight, photographer, takenAt });

/**
 * A comment, with dive facts and the visitor's waiting photos when given.
 * Comment, facts and photos are saved together or not at all; throws
 * PhotosNotFound when a photo is not the visitor's or no longer waiting.
 */
export async function addComment(
  slug: string,
  voter: string,
  author: string | null,
  body: string,
  extras: { checkin?: CheckinFacts | null; photos?: number[] } = {}
): Promise<PublicComment> {
  const createdAt = new Date().toISOString();
  const client = await db();
  const insert = { sql: "insert into comments (slug, author, body, voter, created_at) values (?, ?, ?, ?, ?)", args: [slug, author, body, voter, createdAt] };
  const photoIds = extras.photos ?? [];
  const checkin = extras.checkin ?? null;
  if (!checkin && photoIds.length === 0) {
    const result = await client.execute(insert);
    return { id: Number(result.lastInsertRowid), author, body, createdAt, mine: true, checkin: null, photos: [] };
  }
  const tx = await client.transaction("write");
  let id: number;
  try {
    id = Number((await tx.execute(insert)).lastInsertRowid);
    await attachCheckin(tx, id, slug, voter, checkin, photoIds);
    await tx.commit();
  } catch (error) {
    await tx.rollback().catch(() => undefined);
    throw error;
  } finally {
    tx.close();
  }
  const details = await checkinDetails([id], false);
  return { id, author, body, createdAt, mine: true, checkin, photos: (details.photos.get(id) ?? []).map(publicPhoto) };
}

/** Deletes a comment, with its dive facts and photos, only for the visitor who wrote it. True when one was deleted. */
export async function deleteOwnComment(slug: string, id: number, voter: string): Promise<boolean> {
  const result = await (await db()).execute({ sql: "delete from comments where id = ? and slug = ? and voter = ?", args: [id, slug, voter] });
  if (result.rowsAffected === 0) return false;
  // Its photos stop being served with the comment gone; a failure here is swept up later.
  await deleteCheckin(id).catch((error) => console.error("Deleting check-in failed", id, error));
  return true;
}

export async function recentComments(limit = 200): Promise<ModeratedComment[]> {
  const result = await (await db()).execute({ sql: "select id, slug, author, body, created_at, hidden from comments order by id desc limit ?", args: [limit] });
  const details = await checkinDetails(result.rows.map((row) => Number(row.id)), true);
  return result.rows.map((row) => {
    const id = Number(row.id);
    return {
      id,
      slug: String(row.slug),
      author: (row.author as string | null) ?? null,
      body: String(row.body),
      createdAt: String(row.created_at),
      hidden: Number(row.hidden) === 1,
      checkin: details.checkins.get(id) ?? null,
      photos: details.photos.get(id) ?? [],
    };
  });
}

export async function setCommentHidden(id: number, hidden: boolean): Promise<boolean> {
  const result = await (await db()).execute({ sql: "update comments set hidden = ? where id = ?", args: [hidden ? 1 : 0, id] });
  return result.rowsAffected > 0;
}

/** Plain text as written, without control characters and with at most two blank lines in a row. */
export function cleanText(value: string, max: number): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}
