// The systemd timer runs once daily with TZ=Europe/Oslo. Never read message bodies.
import { Database } from "bun:sqlite";
import { fileURLToPath } from "node:url";
import { deliverMail } from "../../lib/accounts/mail";

type Subscriber = { id: string; email: string; digest_since: number; digest_frequency: "daily" | "weekly" };

export async function sendDigests(db: Database, now: Date, send = deliverMail) {
  const today = new Date(now);
  today.setHours(8, 0, 0, 0);
  if (today > now) today.setDate(today.getDate() - 1);
  const monday = new Date(today);
  monday.setDate(today.getDate() - (today.getDay() + 6) % 7);
  const eligible = "role='admin' and length(email)>0 and digest_frequency in ('daily','weekly') and digest_since is not null";
  const ids = db.query<{ id: string }, []>(`select id from accounts where ${eligible}`).all();
  let sent = 0, failed = 0;
  for (const { id } of ids) {
    // Recheck the role and preference after each previous recipient's network call.
    const row = db.query<Subscriber, [string]>(
      `select id,email,digest_since,digest_frequency from accounts where id=? and ${eligible}`
    ).get(id);
    if (!row) continue;
    const since = row.digest_since;
    const until = (row.digest_frequency === "weekly" ? monday : today).getTime();
    if (since >= until) continue;
    const start = new Date(since).toISOString(), end = new Date(until).toISOString();
    const counts = db.query<{ feedback: number; claims: number; comments: number; pictures: number }, [string,string,number,number,string,string,string,string]>(`
      select
        (select count(*) from feedback where handled=0 and created_at>=? and created_at<?) feedback,
        (select count(*) from profile_claims where status='pending' and created>=? and created<?) claims,
        (select count(*) from comments where hidden=0 and created_at>=? and created_at<?) comments,
        (select count(*) from page_pictures where hidden=0 and created_at>=? and created_at<?) pictures
    `).get(start, end, since, until, start, end, start, end)!;
    if (Object.values(counts).some(Boolean)) {
      const lines = [
        "Nytt til moderering på Dykkepedia", "",
        counts.feedback && `Ubehandlede tilbakemeldinger: ${counts.feedback}`,
        counts.claims && `Profilsøknader til vurdering: ${counts.claims}`,
        counts.comments && `Kommentarer og dykkelogger: ${counts.comments}`,
        counts.pictures && `Artikkelbilder: ${counts.pictures}`,
        "", "Åpne moderering på https://dykkepedia.com/moderering", "",
        "Endre eller slå av oppsummeringer på https://dykkepedia.com/konto",
      ].filter(line => typeof line === "string");
      try {
        await send(row.email, "Nytt til moderering på Dykkepedia", lines.join("\n"), `digest-${id}-${since}-${until}`);
        sent++;
      } catch {
        failed++;
        continue;
      }
    }
    // Never resurrect an opt-out or replace the cursor of a new subscription.
    db.run(`update accounts set digest_since=? where id=? and email=? and digest_since=? and role='admin'`,
      [until, id, row.email, since]);
  }
  return { sent, failed };
}

if (import.meta.main) {
  const url = process.env.EDITS_DATABASE_URL;
  if (!url?.startsWith("file:/") || process.env.TZ !== "Europe/Oslo" || process.env.NODE_ENV !== "production"
      || process.env.DYKKEPEDIA_ORIGIN !== "https://dykkepedia.com") throw Error("Invalid digest configuration");
  const db = new Database(fileURLToPath(url), { readwrite: true, create: false });
  try {
    db.exec("pragma busy_timeout=5000; pragma trusted_schema=off");
    const result = await sendDigests(db, new Date());
    console.log("Moderation digests", result);
    if (result.failed) process.exitCode = 1;
  } finally {
    db.close();
  }
}
