/**
 * Pages from the previous wiki (docs/talk-and-profiles.md): a
 * contributor's profile (/wiki/Bruker:Name) and the project pages shown
 * (/wiki/Dykkepedia:Om and three more). Server components.
 */
import type { RenderArea } from "@/components/edit/edit-area";
import { accountsEnabled } from "@/lib/accounts/enabled";
import { ProfileLink } from "@/components/accounts/public-profile";
import type { ReactNode } from "react";
import type { ImageInfo } from "@/lib/content/types";
import { ProjectActions } from "@/components/accounts/account-link";
import type { EntryDetail } from "@/lib/content/types";
import { type PersonRecord, SHOW_USER_PAGE_TEXT, editedPage } from "@/lib/content/archive";
import { getMediaIndex } from "@/lib/content/load";
import { oldPageSlug } from "@/lib/content/namespaces";
import { buildFromDoc } from "@/lib/doc/page-doc";
import { formatDate } from "@/lib/format";
import { imageSource, mediaUrl } from "@/lib/media-url";
import { mediaKey } from "@/lib/utils";
import { wikiHref } from "@/lib/wiki-namespaces";
import { InlineContent, WikiContent } from "@/components/wiki-content";
import { Breadcrumbs, HeroImage } from "@/components/detail/parts";
import { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { MediaImage } from "@/components/media-image";

const day = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const formatDay = (value: string) => day.format(new Date(`${value}T12:00:00Z`));

/** A file name's key in the picture index; a stray "%" in an old name must not break the page. */
function fileKey(file: string) {
  try {
    return mediaKey(file);
  } catch {
    return file.replaceAll("_", " ").trim().toLocaleLowerCase("nb-NO");
  }
}

/** Lists this long show their first rows and fold the rest. */
const SHOWN_AT_ONCE = 40;

function FromEarlierVersion({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      <span className="inline-flex h-6 items-center rounded-full bg-muted px-2.5 text-xs font-semibold text-ink">Fra forrige versjon av Dykkepedia</span>
      <span>{children}</span>
    </p>
  );
}

/* Project pages ---------------------------------------------------------------- */

export function ProjectView({ detail, original, edit }: { detail: EntryDetail; original: boolean; edit?: RenderArea }) {
  const field: RenderArea = edit ?? ((_, content) => content);
  const { slug } = detail;
  const licence = slug === "Dykkepedia:Tillatelser";
  return (
    <article className="w-full pb-16">
      <header className="title-band">
        <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-5 sm:px-6 sm:pt-6">
          <Breadcrumbs items={[{ href: "/om", label: "Om" }, licence ? { href: "/om#lisens", label: "Data og lisenser" } : { href: "/om#historie", label: "Historie" }]} />
          <h1 className="mt-4 text-balance break-words font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">{detail.title}</h1>
          {original && <FromEarlierVersion>Sist oppdatert {formatDate(detail.updatedAt)}.</FromEarlierVersion>}
          {accountsEnabled && <ProjectActions slug={slug} editing={!!edit} />}
        </div>
      </header>
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        {detail.image ? field("image", <WholeImage image={detail.image} />) : null}
        {field("text", <WikiContent blocks={detail.blocks} className="mt-8 [&>h2:first-child]:mt-0" />)}
        {edit && !detail.image && edit("image", null, "mt-8")}
      </div>
    </article>
  );
}

/** The project pages lead with Dykkepedia's logo: shown whole, at most its own size, not cropped to a photo frame. */
export function WholeImage({ image }: { image: ImageInfo }) {
  const source = imageSource(image);
  if (!source) return null;
  return (
    <a href={source.src} data-lightbox data-width={image.width} data-height={image.height} className="mt-6 block w-fit max-w-full">
      <MediaImage src={source.src} unoptimized={source.unoptimized} alt={image.alt} width={image.width} height={image.height} sizes="(min-width: 640px) 448px, 100vw" className="h-auto w-full max-w-md" />
    </a>
  );
}

/* Profiles -------------------------------------------------------------------- */

function Folded<T>({ rows, render, more }: { rows: T[]; render: (row: T, index: number) => ReactNode; more: string }) {
  const list = "divide-y divide-border border-y border-border";
  return (
    <>
      <ol className={list}>{rows.slice(0, SHOWN_AT_ONCE).map(render)}</ol>
      {rows.length > SHOWN_AT_ONCE ? (
        <details className="group">
          <summary className="cursor-pointer py-3 text-sm font-semibold text-link underline underline-offset-2 group-open:hidden">{more}</summary>
          <ol className={`${list} border-t-0`}>{rows.slice(SHOWN_AT_ONCE).map((row, index) => render(row, index + SHOWN_AT_ONCE))}</ol>
        </details>
      ) : null}
    </>
  );
}

function Row({ date, title, note }: { date: string; title: ReactNode; note?: string }) {
  return (
    <li className="grid gap-x-4 py-2.5 text-sm sm:grid-cols-[7.5rem_minmax(0,1fr)]">
      <span className="text-muted-foreground tabular">{formatDay(date)}</span>
      <div className="min-w-0">
        <p className="break-words font-semibold text-ink">{title}</p>
        {note ? <p className="mt-0.5 break-words text-muted-foreground">{note}</p> : null}
      </div>
    </li>
  );
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString("nb-NO")} ${n === 1 ? one : many}`;

export function ProfileView({ slug, person }: { slug: string; person: PersonRecord }) {
  const media = getMediaIndex();
  const userPage = SHOW_USER_PAGE_TEXT && person.userPage ? { ...person.userPage, detail: buildFromDoc(slug, person.userPage.doc, person.userPage.updatedAt).detail } : null;
  const dates = [...person.edits.map((edit) => edit[1]), ...person.uploads.map((upload) => upload[1])].sort();
  const years = dates.length ? [dates[0].slice(0, 4), dates[dates.length - 1].slice(0, 4)] : null;
  const span = years ? (years[0] === years[1] ? `i ${years[0]}` : `${years[0]}–${years[1]}`) : null;
  const parts = [person.edits.length ? count(person.edits.length, "endring", "endringer") : null, person.uploads.length ? count(person.uploads.length, "bilde", "bilder") : null].filter(Boolean);

  return (
    <article className="w-full pb-16">
      <header className="title-band">
        <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-8 sm:px-6 sm:pt-10">
          <h1 className="break-words font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">{person.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-muted-foreground">
            <span className="inline-flex h-6 items-center rounded-full bg-card px-2.5 text-xs font-semibold text-ink ring-1 ring-inset ring-border">Bidragsyter</span>
            {parts.length ? (
              <span>
                {parts.join(" og ")} i forrige versjon av Dykkepedia{span ? `, ${span}` : ""}.
              </span>
            ) : null}
          </p>
          {accountsEnabled && <ProfileLink slug={slug} name={person.name} />}
        </div>
      </header>
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        {userPage ? (
          <section aria-labelledby="brukerside" className="mt-10">
            <h2 id="brukerside" className="font-display text-2xl font-bold tracking-tight text-ink">
              Brukerside
            </h2>
            <FromEarlierVersion>
              Sist oppdatert {formatDate(userPage.updatedAt)}
              {userPage.by === person.name ? "" : ` av ${userPage.by ?? "anonym"}`}.
            </FromEarlierVersion>
            {userPage.detail.image ? (
              <div className="mt-5 max-w-sm">
                <HeroImage image={userPage.detail.image} caption={userPage.detail.imageCaption} preload={false} sizes="384px" />
              </div>
            ) : null}
            {userPage.detail.facts.length > 0 ? (
              <dl className="mt-5 divide-y divide-border border-y border-border text-sm">
                {userPage.detail.facts.map((fact) => (
                  <div key={fact.key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-2">
                    <dt className="text-muted-foreground">{fact.label}</dt>
                    <dd className="text-foreground [&_a]:text-link [&_a]:underline">
                      <InlineContent nodes={fact.value} />
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <WikiContent blocks={userPage.detail.blocks} className="mt-6 [&>h2:first-child]:mt-0" />
          </section>
        ) : null}

        {person.edits.length > 0 ? (
          <section aria-labelledby="endringer" className="mt-12">
            <h2 id="endringer" className="font-display text-2xl font-bold tracking-tight text-ink">
              Endringer
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Før 2023 er bare siste endring per side bevart.</p>
            <div className="mt-4">
              <Folded
                rows={person.edits}
                more={`Vis alle ${count(person.edits.length, "endring", "endringer")}`}
                render={([page, date, comment], index) => {
                  const [title, ns] = editedPage(page) ?? ["", 0];
                  const target = oldPageSlug(title, ns);
                  return <Row key={index} date={date} note={comment} title={target ? <HoverPrefetchLink href={wikiHref(target)} className="text-link underline underline-offset-2">{title}</HoverPrefetchLink> : title} />;
                }}
              />
            </div>
          </section>
        ) : null}

        {person.uploads.length > 0 ? (
          <section aria-labelledby="bilder" className="mt-12">
            <h2 id="bilder" className="font-display text-2xl font-bold tracking-tight text-ink">
              Bilder
            </h2>
            <div className="mt-4">
              <Folded
                rows={person.uploads}
                more={`Vis alle ${count(person.uploads.length, "bilde", "bilder")}`}
                render={([file, date, comment], index) => {
                  const stored = media.get(fileKey(file));
                  const src = stored ? mediaUrl(stored[0]) : null;
                  const title =
                    src && stored?.length === 3 ? (
                      <a href={src} data-lightbox data-width={stored[1]} data-height={stored[2]} className="text-link underline underline-offset-2">
                        {file}
                      </a>
                    ) : (
                      file
                    );
                  return <Row key={index} date={date} note={comment} title={title} />;
                }}
              />
            </div>
          </section>
        ) : null}
      </div>
    </article>
  );
}
