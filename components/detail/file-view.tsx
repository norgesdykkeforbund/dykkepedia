import { Footer } from "@/components/footer";
import Link from "@/components/hover-prefetch-link";
import { MediaImage } from "@/components/media-image";
import { WikiContent } from "@/components/wiki-content";
import { getArchiveFiles } from "@/lib/content/archive-files";
import { pageTitle } from "@/lib/content/load";
import { formatDate } from "@/lib/format";
import { fileTitle } from "@/lib/legacy/media";
import { SITE_LICENCE } from "@/lib/licence";
import { mediaUrl } from "@/lib/media-url";
import { getPictureFacts, PERMISSIONS_PAGE } from "@/lib/pictures";
import { readingHref } from "@/lib/wiki-namespaces";

/** A permanent destination for the wiki's file description and attribution links. */
export function FileView({ path }: { path: string }) {
  const src = mediaUrl(path)!;
  const title = fileTitle(path).slice(4).replaceAll("_", " ");
  const facts = getPictureFacts()[path];
  const size = getArchiveFiles().get(path);
  const places = [...new Set(facts.places.map(place => place.slug))];
  return (
    <>
      <main id="innhold" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <Link href="/bilder" className="text-sm text-link">← Bildearkiv</Link>
        <h1 className="my-5 break-words font-display text-3xl font-bold text-ink">{title}</h1>
        <figure>
          <a href={src} data-lightbox data-width={size?.width} data-height={size?.height} className="relative block h-[55svh] rounded-xl bg-muted">
            <MediaImage src={src} alt={title} fill sizes="(max-width: 1024px) 100vw, 960px" className="object-contain" fallbackToFile />
          </a>
          <figcaption className="mt-4 space-y-3 break-words text-sm text-muted-foreground [&_a]:text-link">
            {facts.description?.length ? <WikiContent blocks={facts.description} /> : null}
            {facts.credit && <p>{facts.credit}</p>}
            {facts.uploader && <p>Lastet opp av <Link href={readingHref(facts.uploader.slug)}>{facts.uploader.name}</Link>{facts.uploaded && " · " + formatDate(facts.uploaded)}</p>}
            <p><a href={src}>Vis originalfilen</a>{size?.width && size.height ? ` · ${size.width} × ${size.height}` : ""}</p>
            <p>
              <a href={SITE_LICENCE.url}>{SITE_LICENCE.short}</a>, med mindre annet er angitt
              {facts.permission && <> · <Link href={readingHref(PERMISSIONS_PAGE)}>Brukt med tillatelse fra {facts.permission}</Link></>}
            </p>
          </figcaption>
        </figure>
        {places.length > 0 && (
          <ul className="mt-6 flex flex-wrap gap-4 border-t border-border pt-5">
            {places.map(slug => <li key={slug}><Link href={readingHref(slug)} className="text-link">{pageTitle(slug) ?? slug.replaceAll("_", " ")}</Link></li>)}
          </ul>
        )}
      </main>
      <Footer />
    </>
  );
}
