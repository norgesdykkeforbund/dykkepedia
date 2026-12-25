import { accountsEnabled } from "@/lib/accounts/enabled";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ArticleView } from "@/components/detail/article-view";
import { PublicProfile } from "@/components/accounts/public-profile";
import { ProfileView, ProjectView } from "@/components/detail/archive-views";
import { EntryView } from "@/components/detail/entry-view";
import { TalkView } from "@/components/detail/talk-view";
import { Footer } from "@/components/footer";
import type { MapPoint } from "@/components/map/gl";
import { placePictures } from "@/lib/content/archive-files";
import { getPerson, getProjectPage } from "@/lib/content/archive";
import { getPageSlugs } from "@/lib/content/load";
import { getLiveArticles, getLiveEntries, getLivePage, talkOf } from "@/lib/content/live";
import { resolveInNamespace } from "@/lib/content/namespaces";
import { uploadsInBlocks } from "@/lib/doc/uploads";
import { haversineKm } from "@/lib/geo";
import { pictureDates } from "@/lib/page-pictures";
import { pageVersions } from "@/lib/history";
import { ABOUT_SLUG, decodedTitle, splitNamespace, wikiHref } from "@/lib/wiki-namespaces";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = true;

export function generateStaticParams() {
  // Generate on first request against the host's edit database, then cache
  // until revalidatePage runs. A clean CI runner has no visitor revisions.
  if (process.env.DYKKEPEDIA_STANDALONE === "true") return [];
  return getPageSlugs().map((slug) => ({ slug }));
}

/**
 * A profile or project page (from content/archive/): its slug as
 * written here, a redirect for other spellings, or null.
 */
function archivedView(requested: string): { profile: string } | { project: string } | { redirect: string } | null {
  const namespaced = splitNamespace(requested);
  if (!namespaced || namespaced.ns === "talk") return null;
  const slug = resolveInNamespace(requested);
  if (!slug) return null;
  if (slug !== requested) return { redirect: slug };
  return namespaced.ns === "profile" ? { profile: slug } : { project: slug };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = decodedTitle((await params).slug);
  const archived = archivedView(slug);
  if (archived && "profile" in archived) return { title: getPerson(archived.profile)?.name, robots: { index: false } };
  if (archived && "project" in archived) return { title: getProjectPage(archived.project)?.doc.title, alternates: { canonical: wikiHref(archived.project) } };
  const ns = splitNamespace(slug);
  if (accountsEnabled && ns?.ns === "profile") return { title: ns.rest.replaceAll("_", " "), robots: { index: false } };
  if (ns && ns.ns !== "talk") return {};
  const live = await getLivePage(slug);
  if (!live || "redirect" in live) return {};
  const { page } = live;
  if (live.talk) {
    // An empty discussion is only an invitation; search engines get the ones with text.
    return { title: `Diskusjon: ${live.talk.main?.title ?? page.title.replace(/^Diskusjon:\s*/, "")}`, alternates: { canonical: wikiHref(page.slug) }, robots: page.blocks.length ? undefined : { index: false } };
  }
  return {
    title: page.title,
    description: page.excerpt ?? undefined,
    alternates: {
      canonical: `/wiki/${encodeURIComponent(page.slug)}`,
      // The clean Markdown version, served by app/api/v1/pages/[slug]/markdown
      // through the /wiki/<slug>.md rewrite in proxy.ts.
      types: { "text/markdown": `${wikiHref(page.slug)}.md` },
    },
  };
}

/** Up to 40 other places within 25 km, nearest first. */
async function nearbyPoints(slug: string, lat: number, lon: number): Promise<MapPoint[]> {
  return (await getLiveEntries())
    .flatMap((entry) => {
      if (entry.slug === slug || entry.lat === null || entry.lon === null) return [];
      const km = haversineKm(lat, lon, entry.lat, entry.lon);
      return km <= 25 ? [{ km, point: { slug: entry.slug, title: entry.title, kind: entry.kind, level: entry.level?.min ?? null, lat: entry.lat, lon: entry.lon } }] : [];
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, 40)
    .map(({ point }) => point);
}

export default async function WikiPage({ params }: Props) {
  const slug = decodedTitle((await params).slug);
  const archived = archivedView(slug);
  if (archived && "redirect" in archived) permanentRedirect(wikiHref(archived.redirect));
  if (archived) {
    const person = "profile" in archived ? getPerson(archived.profile) : null;
    if ("project" in archived && archived.project === ABOUT_SLUG) permanentRedirect("/om");
    const project = "project" in archived ? await getLivePage(archived.project) : null;
    return (
      <>
        <main id="innhold" className="flex-1">
          {"profile" in archived && person ? <ProfileView slug={archived.profile} person={person} /> : null}
          {project && "page" in project ? <ProjectView detail={project.page} original={project.revisionId === null} /> : null}
        </main>
        <Footer />
      </>
    );
  }
  const ns = splitNamespace(slug);
  if (accountsEnabled && ns?.ns === "profile") return <><PublicProfile name={ns.rest} /><Footer /></>;
  if (ns && ns.ns !== "talk") notFound();

  const live = await getLivePage(slug);
  if (!live) notFound();
  if ("redirect" in live) permanentRedirect(splitNamespace(live.redirect) ? wikiHref(live.redirect) : `/wiki/${encodeURIComponent(live.redirect)}`);

  const { page, entry } = live;
  if (live.talk) {
    return (
      <>
        <main id="innhold" className="flex-1">
          <TalkView page={page} talk={live.talk} />
        </main>
        <Footer />
      </>
    );
  }
  // The old wiki front page is replaced by the map and the overview.
  if (page.slug === "Forside") permanentRedirect("/oversikt");
  const versions = await pageVersions(page.slug, { imported: live.imported, saved: live.revisionId !== null });
  const talk = await talkOf(page.slug);

  return (
    <>
      <main id="innhold" className="flex-1">
        {page.kind === "article" ? (
          <ArticleView page={page} summary={(await getLiveArticles()).find((article) => article.slug === page.slug) ?? null} versions={versions} talk={talk} />
        ) : (
          <EntryView
            page={page}
            summary={entry}
            nearby={page.lat !== null && page.lon !== null ? await nearbyPoints(page.slug, page.lat, page.lon) : []}
            pictures={page.kind === "dive_site" || page.kind === "wreck" ? placePictures(page, undefined, await pictureDates(uploadsInBlocks(page.blocks))) : []}
            versions={versions}
            talk={talk}
          />
        )}
      </main>
      <Footer />
    </>
  );
}
