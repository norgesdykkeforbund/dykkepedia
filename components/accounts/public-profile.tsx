import { connection } from "next/server";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { contributorHref } from "./contributor-href";
import { nameKey } from "@/lib/accounts/names";
import { wikiHref } from "@/lib/wiki-namespaces";

export async function ProfileLink({ slug, name }: { slug: string; name: string }) {
  await connection();
  const owner = (
    await (
      await db()
    ).execute({
      sql: "select a.name from profile_claims c join accounts a on c.account=a.id where c.slug=? and c.status='approved'",
      args: [slug],
    })
  ).rows[0];
  return (
    <p className="mt-3 text-sm text-link underline underline-offset-2">
      {owner ? (
        <a href={contributorHref(String(owner.name))}>Nåværende profil · {String(owner.name)}</a>
      ) : (
        <a href={`/konto?bruker=${encodeURIComponent(name)}`}>Er dette profilen din?</a>
      )}
    </p>
  );
}

export async function PublicProfile({ name }: { name: string }) {
  await connection();
  const client = await db();
  const profile = (
    await client.execute({
      sql: `select a.name, c.slug from accounts a left join profile_claims c on c.account=a.id and c.status='approved'
          where a.name_key=?`,
      args: [nameKey(name)],
    })
  ).rows[0];
  if (!profile) notFound();
  const edits = await client.execute({
    sql: `select r.id,r.slug,r.created_at from accounts a join revision_authors ra on ra.account=a.id
          join revisions r on r.id=ra.revision where a.name_key=? order by r.id desc limit 100`,
    args: [nameKey(name)],
  });
  return (
    <main id="innhold" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="break-words font-display text-4xl font-bold text-ink">{String(profile.name)}</h1>
      {profile.slug && (
        <a className="mt-4 block text-link underline" href={wikiHref(String(profile.slug))}>
          Tidligere profil · {String(profile.slug).slice(7).replaceAll("_", " ")}
        </a>
      )}
      <h2 className="mb-3 mt-10 font-display text-2xl font-bold">Siste endringer</h2>
      {!edits.rows.length && <p>Ingen endringer ennå.</p>}
      <ul className="divide-y divide-border">
        {edits.rows.map((row) => (
          <li key={String(row.id)} className="flex flex-wrap justify-between gap-2 py-3">
            <a className="text-link underline" href={`${wikiHref(String(row.slug))}/historikk?vis=${row.id}`}>
              {String(row.slug).replaceAll("_", " ")}
            </a>
            <time className="text-muted-foreground">{new Date(String(row.created_at)).toLocaleDateString("nb-NO")}</time>
          </li>
        ))}
      </ul>
    </main>
  );
}
