import type { RenderArea } from "@/components/edit/edit-area";
import { sectionAliases } from "@/lib/content/section-aliases";
import { getImportedDoc } from "@/lib/content/load";
import { ContentsMenu, TocList, contentsHeadings } from "@/components/detail/contents";
import type { ArticleSummary, EntryDetail } from "@/lib/content/types";
import { WikiContent } from "@/components/wiki-content";
import { EditLink, PageHero, heroFit } from "@/components/detail/parts";
import { ArticleShell } from "@/components/detail/article-layout";
import { PageFooter, withoutImage } from "@/components/detail/entry-view";
import { ChangedFacts } from "@/components/detail/diff-parts";
import type { FieldChange } from "@/lib/doc/diff";
import type { Version } from "@/lib/version";
import { TalkLink } from "@/components/detail/talk-view";
import { HistoryLink } from "@/components/detail/changelog";

type Props = {
  edit?: RenderArea;
  page: EntryDetail;
  summary: ArticleSummary | null;
  preview?: boolean;
  /** A version from the history (with `preview`): the facts that changed against the version compared with. */
  changes?: FieldChange[];
  /** Every version of the page, newest first, for the changelog. */
  versions?: Version[];
  /** The page's discussion (components/detail/talk-view.tsx). */
  talk?: { slug: string; exists: boolean } | null;
};

export function ArticleView({ page, summary, preview = false, changes, versions, talk = null, edit }: Props) {
  const headings = contentsHeadings(page.blocks);
  const field: RenderArea = edit ?? ((_, content) => content);
  const showToc = headings.length >= 3;

  return (
    <ArticleShell
      title={page.title}
      summary={summary}
      hero={
        page.image ? field("image",
          <PageHero image={page.image} caption={page.imageCaption} mark={changes?.some((change) => change.key === "image") ? "diff-frame-ins" : undefined} />
        ) : null
      }
      heroFit={page.image ? heroFit(page.image) : null}
      actions={
        preview ? null : (
          <>
            {talk ? <TalkLink talk={talk} /> : null}
            <EditLink slug={page.slug} editing={!!edit} />
            {versions && versions.length > 0 ? <HistoryLink slug={page.slug} count={versions.length} /> : null}
          </>
        )
      }
      toc={
        showToc ? (
          <nav aria-label="Innhold" className="hidden lg:block">
            <div className="sticky top-[calc(var(--sticky-top)+1.5rem)]">
              <p className="text-sm font-semibold text-ink">Innhold</p>
              <TocList headings={headings} />
            </div>
          </nav>
        ) : null
      }
    >
      {showToc ? <ContentsMenu headings={headings} className="mb-8 lg:hidden" /> : null}
      {changes ? <ChangedFacts changes={changes} className="mb-8" /> : null}
      {/* The picture is at the top; not again in the text. */}
      {field("text", <WikiContent blocks={withoutImage(page.blocks, page.image)} aliases={!preview ? sectionAliases(page.kind, page.blocks, getImportedDoc(page.slug)?.doc.sections[0]?.blocks) : undefined} className="[&>h2:first-child]:mt-0" />)}
      {edit && !page.image && edit("image", null, "mt-8")}
      {preview ? null : (
        <div className="mt-12">
          <PageFooter page={page} versions={versions} />
        </div>
      )}
    </ArticleShell>
  );
}
