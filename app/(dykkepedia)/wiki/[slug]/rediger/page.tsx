import { editorAnchors } from "@/lib/doc/page-doc";
import { EditArea, type RenderArea } from "@/components/edit/edit-area";
import { AboutView } from "@/components/detail/about-view";
import { ProjectView } from "@/components/detail/archive-views";
import { ArticleView } from "@/components/detail/article-view";
import { TalkView } from "@/components/detail/talk-view";
import { EntryView } from "@/components/detail/entry-view";
import { pageVersions } from "@/lib/history";
import { canEditPage } from "@/lib/accounts/page-access";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { PageEditor } from "@/components/edit/page-editor";
import { getLiveArticles, getLiveEntries, getLivePage, talkOf } from "@/lib/content/live";
import { editingAvailable } from "@/lib/revisions";
import { ABOUT_SLUG, isProjectSlug, wikiHref } from "@/lib/wiki-namespaces";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const live = await getLivePage((await params).slug);
  return {
    title:
      live && "page" in live
        ? live.talk
          ? `Rediger diskusjon: ${live.talk.main?.title ?? live.page.title.replace(/^Diskusjon:\s*/, "")}`
          : `Rediger ${live.page.title}`
        : "Rediger",
    robots: { index: false },
  };
}

/**
 * The page in edit mode: its own layout, editable in place
 * (components/edit/page-editor.tsx). A route of its own, so the page itself
 * stays cached and readers never load the editor, while the editor always
 * starts from the newest version and gets every page's title for links.
 */
export default async function EditPage({ params }: Props) {
  const live = await getLivePage((await params).slug);
  if (!live) notFound();
  if ("redirect" in live) permanentRedirect(`${wikiHref(live.redirect)}/rediger`);

  if (!(await canEditPage(live.page.slug))) notFound();
  const [entries, articles] = await Promise.all([getLiveEntries(), getLiveArticles()]);
  const titles = [...entries, ...articles].map(({ slug, title }) => ({ slug, title }));
  const { page, entry } = live;
  const edit: RenderArea = (area, content, className) => (
    <EditArea area={area} anchors={area === "text" ? editorAnchors(live.doc) : undefined} summary={area === "facts" ? entry : undefined} className={className}>
      {content}
    </EditArea>
  );
  let view;
  if (live.talk) view = <TalkView page={page} talk={live.talk} edit={edit} />;
  else if (page.slug === ABOUT_SLUG) view = <AboutView page={page} edit={edit} />;
  else if (isProjectSlug(page.slug)) view = <ProjectView detail={page} original={live.revisionId === null} edit={edit} />;
  else {
    const [versions, talk] = await Promise.all([pageVersions(page.slug, { imported: live.imported, saved: live.revisionId !== null }), talkOf(page.slug)]);
    view =
      page.kind === "article" ? (
        <ArticleView page={page} summary={articles.find((article) => article.slug === page.slug) ?? null} versions={versions} talk={talk} edit={edit} />
      ) : (
        <EntryView page={page} summary={entry} versions={versions} talk={talk} edit={edit} />
      );
  }

  return (
    <main id="innhold" className="flex-1 pb-32">
      <PageEditor slug={page.slug} doc={live.doc} parentId={live.revisionId} canSave={editingAvailable} titles={titles} talk={live.talk}>
        {view}
      </PageEditor>
    </main>
  );
}
