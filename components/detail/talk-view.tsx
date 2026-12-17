import type { RenderArea } from "@/components/edit/edit-area";
import { ArrowLeft, History, MessageSquarePlus, MessagesSquare } from "lucide-react";
import Link from "@/components/hover-prefetch-link";
import type { ReactNode } from "react";
import type { EntryDetail } from "@/lib/content/types";
import type { TalkOf } from "@/lib/content/live";
import { formatDate } from "@/lib/format";
import { wikiHref } from "@/lib/wiki-namespaces";
import { WikiContent } from "@/components/wiki-content";
import { Breadcrumbs, EditLink } from "@/components/detail/parts";

const button = "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-ink no-underline hover:bg-muted";

/** On a page: the way to its discussion, saying whether anything is written there. */
export function TalkLink({ talk }: { talk: { slug: string; exists: boolean } }) {
  return (
    <Link href={wikiHref(talk.slug)} className={talk.exists ? button : `${button} border-dashed bg-transparent font-medium text-muted-foreground hover:text-ink`} title={talk.exists ? "Les diskusjonen om siden" : "Ingen diskusjon ennå"}>
      {talk.exists ? <MessagesSquare className="size-4" aria-hidden /> : <MessageSquarePlus className="size-4" aria-hidden />}
      Diskusjon
      {talk.exists ? <span className="size-1.5 rounded-full bg-link" aria-hidden /> : null}
      <span className="sr-only">{talk.exists ? "(finnes)" : "(ingen ennå)"}</span>
    </Link>
  );
}

/** The title of a discussion. */
export function talkTitle(pageTitle: string, talk: TalkOf) {
  return talk.main?.title ?? pageTitle.replace(/^Diskusjon:\s*/, "");
}

/** A discussion's title band: breadcrumb, title and archive notice; shared with the editor. Full width, so its caller is too. */
export function TalkHeading({ title, talk, children }: { title: string; talk: TalkOf; children?: ReactNode }) {
  const main = talk.main;
  return (
    <header className="title-band">
      <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-5 sm:px-6 sm:pt-6">
        <Breadcrumbs items={main ? [{ href: wikiHref(main.slug), label: main.title }] : [{ href: "/oversikt", label: "Oversikt" }]} />
        <h1 className="mt-4 text-balance break-words font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          <span className="text-muted-foreground">Diskusjon:</span> {title}
        </h1>
        {!main && <p className="mt-2 text-sm text-muted-foreground">Diskusjon fra forrige versjon av Dykkepedia. Siden er ikke lenger tilgjengelig.</p>}
        {children}
      </div>
    </header>
  );
}

/** A discussion: the page discussed, what is written, and the way to add to it. */
export function TalkView({ page, talk, edit }: { page: EntryDetail; talk: TalkOf; edit?: RenderArea }) {
  const main = talk.main;
  const title = talkTitle(page.title, talk);
  const href = wikiHref(page.slug);
  const updated = formatDate(page.updatedAt);
  const empty = page.blocks.length === 0;

  return (
    <article className="w-full pb-16">
      <TalkHeading title={title} talk={talk}>
        <p className="mt-5 flex flex-wrap gap-2">
          {main ? (
            <Link href={wikiHref(main.slug)} className={button}>
              <ArrowLeft className="size-4" aria-hidden />
              Til siden
            </Link>
          ) : null}
          <EditLink slug={page.slug} editing={!!edit} label={empty ? "Start diskusjon" : "Rediger"} />
          <Link href={`${href}/historikk`} className={button}>
            <History className="size-4" aria-hidden />
            Historikk
          </Link>
        </p>
      </TalkHeading>

      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        {edit ? edit("talk", empty ? null : <WikiContent blocks={page.blocks} className="[&>h2:first-child]:mt-0" />, "mt-8") : !empty && <WikiContent blocks={page.blocks} className="mt-8 [&>h2:first-child]:mt-0" />}
        {!empty && updated && (
          <footer className="mt-12 border-t border-border pt-5 text-sm text-muted-foreground">Sist oppdatert {updated}</footer>
        )}
      </div>
    </article>
  );
}
