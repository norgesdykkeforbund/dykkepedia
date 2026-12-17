import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import Link, { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { MediaImage } from "@/components/media-image";
import { getMediaIndex, pageTitle } from "@/lib/content/load";
import { inlineText } from "@/lib/doc/model";
import { mediaUrl } from "@/lib/media-url";
import { type PictureFacts, type PlaceReason, getPictureFacts } from "@/lib/pictures";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Bildearkiv",
  description: "Alle bildene på Dykkepedia, også de som ikke står på noen side.",
  robots: { index: false },
};

const PER_PAGE = 60;
/** `sted=-`: pictures with no place. */
const NO_PLACE = "-";

const REASON_LABEL: Record<PlaceReason, string> = {
  page: "På siden",
  "old-version": "Fra en tidligere versjon av siden",
  description: "Lenket fra bildebeskrivelsen",
  filename: "Etter filnavnet",
  "user-page": "På brukersiden",
  talk: "På diskusjonssiden",
  project: "På prosjektsiden",
};

/** A place's name as shown: the page title, a profile's user name or a project page's name. */
function placeName(slug: string): string {
  const title = pageTitle(slug);
  if (title) return title;
  return slug.replace(/^(?:Bruker|Dykkepedia):/, "").replaceAll("_", " ");
}

function placeHref(slug: string) {
  return `/wiki/${encodeURIComponent(slug)}`;
}

/** Newest first by when it was taken, else uploaded; undated last. */
function dateOf(facts: PictureFacts) {
  return facts.taken ?? facts.uploaded ?? "";
}

type Picture = { path: string; facts: PictureFacts; width: number; height: number };

function allPictures(): Picture[] {
  const sizes = new Map<string, [number, number]>();
  for (const [path, width, height] of getMediaIndex().values()) if (width && height) sizes.set(path, [width, height]);
  return Object.entries(getPictureFacts())
    .map(([path, facts]) => {
      const [width, height] = sizes.get(path) ?? [0, 0];
      return { path, facts, width, height };
    })
    .sort((a, b) => dateOf(b.facts).localeCompare(dateOf(a.facts)) || a.path.localeCompare(b.path));
}

type Search = { sted?: string; av?: string; side?: string };

function query(search: Search, change: Search) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...search, ...change })) if (value) params.set(key, value);
  const text = params.toString();
  return text ? `/bilder?${text}` : "/bilder";
}

export default async function PictureArchivePage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const pictures = allPictures();

  // The choices: every place and every uploader that has a picture, with counts.
  const placeCounts = new Map<string, number>();
  const uploaderCounts = new Map<string, { name: string; count: number }>();
  let withoutPlace = 0;
  for (const { facts } of pictures) {
    for (const slug of new Set(facts.places.map((place) => place.slug))) placeCounts.set(slug, (placeCounts.get(slug) ?? 0) + 1);
    if (facts.places.length === 0) withoutPlace += 1;
    if (facts.uploader) {
      const known = uploaderCounts.get(facts.uploader.slug) ?? { name: facts.uploader.name, count: 0 };
      known.count += 1;
      uploaderCounts.set(facts.uploader.slug, known);
    }
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "nb");
  const places = [...placeCounts].map(([slug, count]) => ({ slug, name: placeName(slug), count })).sort(byName);
  const pagePlaces = places.filter((place) => !place.slug.startsWith("Bruker:") && !place.slug.startsWith("Dykkepedia:"));
  const otherPlaces = places.filter((place) => !pagePlaces.includes(place));
  const uploaders = [...uploaderCounts].map(([slug, { name, count }]) => ({ slug, name, count })).sort(byName);

  const place = search.sted || null;
  const uploader = search.av || null;
  const shown = pictures.filter(
    ({ facts }) =>
      (!place || (place === NO_PLACE ? facts.places.length === 0 : facts.places.some((entry) => entry.slug === place))) &&
      (!uploader || facts.uploader?.slug === uploader)
  );
  const pageCount = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const current = Math.min(pageCount, Math.max(1, Number.parseInt(search.side ?? "1", 10) || 1));
  const slice = shown.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const filtered = Boolean(place || uploader);

  return (
    <>
      <main id="innhold" className="flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-10 sm:px-6">
          <header className="max-w-3xl">
            <h1 className="font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">Bildearkiv</h1>
            <p className="mt-4 leading-7 text-muted-foreground">
              {pictures.length.toLocaleString("nb-NO")} bilder
            </p>
          </header>

          <form method="get" action="/bilder" className="mt-8 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Sted eller side</span>
              <select name="sted" defaultValue={place ?? ""} className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm">
                <option value="">Alle</option>
                <option value={NO_PLACE}>Uten sted ({withoutPlace})</option>
                <optgroup label="Steder og sider">
                  {pagePlaces.map((entry) => (
                    <option key={entry.slug} value={entry.slug}>
                      {entry.name} ({entry.count})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Bruker- og prosjektsider">
                  {otherPlaces.map((entry) => (
                    <option key={entry.slug} value={entry.slug}>
                      {entry.name} ({entry.count})
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Lastet opp av</span>
              <select name="av" defaultValue={uploader ?? ""} className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm">
                <option value="">Alle</option>
                {uploaders.map((entry) => (
                  <option key={entry.slug} value={entry.slug}>
                    {entry.name} ({entry.count})
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-2">
              <button type="submit" className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                Vis
              </button>
              {filtered ? (
                <Link href="/bilder" className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground no-underline hover:bg-muted">
                  Nullstill
                </Link>
              ) : null}
            </div>
          </form>

          <p className="mt-6 text-sm text-muted-foreground" aria-live="polite">
            {shown.length === pictures.length ? `${shown.length.toLocaleString("nb-NO")} bilder` : `${shown.length.toLocaleString("nb-NO")} av ${pictures.length.toLocaleString("nb-NO")} bilder`}
            {place && place !== NO_PLACE ? (
              <>
                {" · "}
                <Link href={placeHref(place)} className="text-link">
                  Gå til {placeName(place)}
                </Link>
              </>
            ) : null}
          </p>

          {slice.length > 0 ? (
            <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
              {slice.map((picture) => (
                <PictureCard key={picture.path} picture={picture} place={place} />
              ))}
            </ul>
          ) : (
            <p className="mt-6">Ingen bilder her.</p>
          )}

          {pageCount > 1 ? (
            <nav aria-label="Sider" className="mt-10 flex items-center justify-between gap-3 text-sm">
              <PageLink href={current > 1 ? query(search, { side: String(current - 1) }) : null}>Forrige</PageLink>
              <span className="tabular-nums text-muted-foreground">
                Side {current} av {pageCount}
              </span>
              <PageLink href={current < pageCount ? query(search, { side: String(current + 1) }) : null}>Neste</PageLink>
            </nav>
          ) : null}
        </div>
      </main>
      <Footer />
    </>
  );
}

function PageLink({ href, children }: { href: string | null; children: string }) {
  const style = "inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 font-semibold no-underline";
  if (!href) return <span className={cn(style, "text-muted-foreground opacity-50")}>{children}</span>;
  return (
    <Link href={href} className={cn(style, "text-foreground hover:bg-muted")}>
      {children}
    </Link>
  );
}

function PictureCard({ picture, place }: { picture: Picture; place: string | null }) {
  const src = mediaUrl(picture.path);
  if (!src) return null;
  const { facts } = picture;
  const home = facts.places.find((entry) => entry.slug === place) ?? facts.places[0];
  const description = facts.description ? facts.description.map((block) => (block.type === "paragraph" ? inlineText(block.content) : "")).join(" ").trim() : "";
  const year = dateOf(facts).slice(0, 4);
  const file = picture.path.split("/").pop()?.replaceAll("_", " ") ?? "";
  return (
    <li className="min-w-0">
      <figure>
        <a href={src} data-lightbox data-width={picture.width || undefined} data-height={picture.height || undefined} className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-muted">
          <MediaImage src={src} alt={description || (home ? placeName(home.slug) : file)} fill sizes="(min-width: 640px) 240px, 50vw" className="object-cover" />
        </a>
        <figcaption className="mt-1.5 line-clamp-2 break-words text-sm font-semibold leading-5 text-ink">
          {home ? (
            <HoverPrefetchLink href={placeHref(home.slug)} className="text-ink no-underline hover:underline">
              {placeName(home.slug)}
            </HoverPrefetchLink>
          ) : (
            file
          )}
        </figcaption>
      </figure>
      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
        {[year, place && home && home.slug === place ? REASON_LABEL[home.reason] : null].filter(Boolean).join(" · ")}
      </p>
    </li>
  );
}
