import { notFound, permanentRedirect } from "next/navigation";
import { FileView } from "@/components/detail/file-view";
import { WikiContent } from "@/components/wiki-content";
import { Footer } from "@/components/footer";
import { formatDate } from "@/lib/format";
import { descriptionOnly, filePage, fileTitle } from "@/lib/legacy/media";
import { decodedTitle, wikiHref } from "@/lib/wiki-namespaces";

// File names can differ only by case. Keep distinct records even on hosts
// whose filesystem cannot cache both titles under the same directory.
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const slug = decodedTitle((await params).slug);
  const file = filePage(slug);
  const canonical = file ? fileTitle(file) : descriptionOnly(slug)?.slug;
  return canonical ? { title: canonical.slice(4).replaceAll("_", " "), alternates: { canonical: wikiHref(canonical) } } : {};
}

export default async function PicturePage({ params }: Props) {
  const slug = decodedTitle((await params).slug);
  const file = filePage(slug);
  if (file) {
    if (fileTitle(file) !== slug) permanentRedirect(wikiHref(fileTitle(file)));
    return <FileView path={file} />;
  }
  const archive = descriptionOnly(slug);
  if (!archive) notFound();
  if (archive.slug !== slug) permanentRedirect(wikiHref(archive.slug));
  return (
    <>
      <main id="innhold" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="break-words font-display text-3xl font-bold text-ink">{slug.slice(4).replaceAll("_", " ")}</h1>
        <p className="my-5 text-muted-foreground">Filen mangler i arkivet.</p>
        {archive.blocks.length > 0 && <>
          <p className="mb-3 text-sm font-semibold">Filbeskrivelse fra {formatDate(archive.updatedAt)}</p>
          <WikiContent blocks={archive.blocks} />
        </>}
      </main>
      <Footer />
    </>
  );
}
