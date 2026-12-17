import { Pencil, X } from "lucide-react";
import { wikiHref } from "@/lib/wiki-namespaces";
import Link from "@/components/hover-prefetch-link";
import type { CSSProperties, ReactNode } from "react";
import type { ImageInfo } from "@/lib/content/types";
import type { Inline } from "@/lib/doc/model";
import { imageSource } from "@/lib/media-url";
import { cn } from "@/lib/utils";
import { InlineContent } from "@/components/wiki-content";
import { MediaImage } from "@/components/media-image";

/** Keep the same footprint and scroll position when switching modes. */
export function EditLink({ slug, editing, label = "Rediger" }: { slug: string; editing: boolean; label?: string }) {
  const href = wikiHref(slug);
  const Icon = editing ? X : Pencil;
  return (
    <Link
      href={editing ? href : href + "/rediger"}
      scroll={false}
      className={cn("inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold text-ink no-underline hover:bg-muted",
        editing ? "bg-accent/20" : "bg-card")}
    >
      <Icon className="size-4" aria-hidden />
      <span className="inline-grid text-center">
        <span className="col-start-1 row-start-1 invisible" aria-hidden>{editing ? label : "Avbryt"}</span>
        <span className="col-start-1 row-start-1">{editing ? "Avbryt" : label}</span>
      </span>
    </Link>
  );
}

export function Breadcrumbs({ items }: { items: Array<{ href: string; label: string }> }) {
  return (
    <nav aria-label="Brødsmulesti" className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {items.map((item, index) => (
          <li key={item.href} className="inline-flex items-center gap-1.5">
            {index > 0 ? (
              <span aria-hidden className="text-border">
                /
              </span>
            ) : null}
            <Link href={item.href} className="hover:text-foreground hover:underline">
              {item.label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The title band at the top of a page (`.title-band`, app/globals.css): the
 * breadcrumbs, the page's picture and the title. A wide picture goes across
 * the band above the title; a framed one stands beside the title, centred
 * on it, on wide screens and below it on narrower ones (`heroFit`), so the
 * title is always on the first screen. Shared by place pages and articles,
 * read and edited (entry-layout.tsx, article-layout.tsx).
 *
 * 2026-12-06 (owner: Spring's layout was bad): the framed picture was above
 * the title on phones and tablets, which pushed the title to the bottom of
 * the first screen, and on desktop the title sat at the picture's foot with
 * an empty corner above it. Now the title comes first below 1024px, it is
 * centred beside the picture above that, and FRAMED_MAX is 420×280 instead
 * of 440×352, so the band is about 80px shorter.
 */
export function TitleBand({
  breadcrumbs,
  compact = false,
  hero,
  heroFit,
  children,
}: {
  compact?: boolean;
  breadcrumbs?: Array<{ href: string; label: string }> | null;
  hero?: ReactNode;
  heroFit?: HeroFit | null;
  children: ReactNode;
}) {
  const framed = Boolean(hero) && heroFit === "framed";
  return (
    <header className="title-band">
      <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-5 sm:px-6 sm:pt-6">
        {breadcrumbs ? <Breadcrumbs items={breadcrumbs} /> : null}
        <div className={cn("flex flex-col gap-x-12 gap-y-6", breadcrumbs && "mt-4", framed && (compact ? "flex-row items-center justify-between gap-x-3 sm:gap-x-4 has-[[data-edit-area=image][data-open]]:flex-col has-[[data-edit-area=image][data-open]]:items-start" : "lg:flex-row lg:items-center lg:justify-between"))}>
          {hero ? <div className={cn("min-w-0", framed && "order-last", compact && framed && "w-fit max-w-[34%] shrink-0 sm:max-w-[38%] max-sm:[&_figcaption]:text-xs has-[[data-edit-area=image][data-open]]:max-w-full")}>{hero}</div> : null}
          <div className="min-w-0 max-w-3xl">{children}</div>
        </div>
      </div>
    </header>
  );
}

/** A page title in the title band; long compound names hyphenate on phones (app/globals.css). */
export const PAGE_TITLE_CLASS = "text-balance break-words font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl";

export function HeroImage({
  image,
  caption,
  preload = true,
  sizes = "(min-width: 1024px) 760px, 100vw",
}: {
  image: ImageInfo;
  caption: Inline[] | null;
  preload?: boolean;
  sizes?: string;
}) {
  const source = imageSource(image);
  if (!source) return null;
  const { src, unoptimized } = source;
  // Photos fill the frame; logos, maps and tall or square pictures are shown whole and never enlarged past their size.
  const photo = image.width / image.height >= 1.25;
  return (
    <figure>
      <a href={src} data-lightbox data-width={image.width} data-height={image.height} className="relative block aspect-[3/2] overflow-hidden rounded-xl bg-muted sm:aspect-[16/9]">
        <MediaImage
          src={src}
          unoptimized={unoptimized}
          alt={image.alt}
          fill
          preload={preload}
          sizes={sizes}
          className={photo ? "object-cover" : "object-scale-down p-2"}
        />
      </a>
      <HeroCaption image={image} caption={caption} className="mt-2 break-words text-sm text-muted-foreground [&_a]:text-link [&_a]:underline" />
    </figure>
  );
}

/** A main picture's caption, and the «Foto» name of one uploaded in the editor, as under a picture in the text. */
function HeroCaption({ image, caption, className }: { image: ImageInfo; caption: Inline[] | null; className: string }) {
  const text = caption && caption.length > 0 ? caption : null;
  const credit = "upload" in image && image.credit ? image.credit : null;
  if (!text && !credit) return null;
  return (
    <figcaption className={className}>
      {text ? <InlineContent nodes={text} /> : null}
      {text && credit ? " · " : null}
      {credit ? `Foto: ${credit}` : null}
    </figcaption>
  );
}

/** Narrowest crop of a wide hero, by screen: phone, tablet, desktop. A wider picture is shown whole. */
const HERO_RATIO = { base: 3 / 2, sm: 2, lg: 21 / 9 };
/** A framed picture beside the title is at most this wide and tall (CSS px), and never larger than its own size. */
const FRAMED_MAX = { width: 420, height: 280 };

export type HeroFit = "wide" | "framed";

/**
 * How a page's lead picture sits in the title band. A landscape photo big
 * enough to fill the band without being enlarged goes across it ("wide");
 * anything smaller, square or upright (most of the archive's pictures,
 * logos, maps) is shown whole beside the title ("framed").
 */
export function heroFit(image: Pick<ImageInfo, "width" | "height">): HeroFit {
  return image.width >= 1000 && image.width / image.height >= 1.25 ? "wide" : "framed";
}

/**
 * The box a hero picture is drawn in, shared with the editor
 * (components/edit/page-parts.tsx): a wide one is cropped to the band's
 * shape and never stretched past its own width; a framed one is shown whole
 * on a white mount like a print, at no more than its own size. `sizes` is
 * for the image resizer.
 */
export function heroFrame(image: Pick<ImageInfo, "width" | "height">): {
  fit: HeroFit;
  figureClass: string;
  /** A framed picture: the width it is shown at (CSS px). */
  width?: number;
  figureStyle?: CSSProperties;
  boxClass: string;
  boxStyle?: CSSProperties;
  imageClass: string;
  sizes: string;
} {
  const ratio = image.width / image.height;
  if (heroFit(image) === "wide") {
    return {
      fit: "wide",
      figureClass: "min-w-0",
      boxClass:
        "relative -mx-4 block aspect-[var(--hero-base)] overflow-hidden bg-muted sm:mx-0 sm:aspect-[var(--hero-sm)] sm:rounded-2xl lg:aspect-[var(--hero-lg)] lg:max-h-[min(30rem,60vh)]",
      boxStyle: {
        "--hero-base": Math.max(ratio, HERO_RATIO.base),
        "--hero-sm": Math.max(ratio, HERO_RATIO.sm),
        "--hero-lg": Math.max(ratio, HERO_RATIO.lg),
        maxWidth: image.width,
      } as CSSProperties,
      imageClass: "object-cover",
      sizes: "(min-width: 1152px) 1104px, 100vw",
    };
  }
  const width = Math.round(Math.min(image.width, FRAMED_MAX.width, FRAMED_MAX.height * ratio));
  return {
    fit: "framed",
    figureClass: "max-w-full shrink-0",
    width,
    figureStyle: { width },
    boxClass: "relative block overflow-hidden rounded-xl bg-card p-1.5 shadow-panel ring-1 ring-ink/5",
    imageClass: "block h-auto w-full rounded-lg bg-muted",
    sizes: `${width}px`,
  };
}

/**
 * A page's lead picture in its title band (see `heroFit`), opening enlarged
 * like every picture on the page. Always loaded first: it is the top of the page.
 */
export function PageHero({
  image,
  caption,
  mark,
  className,
}: {
  image: ImageInfo;
  caption: Inline[] | null;
  /** A class for the picture's own box, such as the history's `diff-frame-ins`: it follows the picture's shape. */
  mark?: string;
  className?: string;
}) {
  const source = imageSource(image);
  if (!source) return null;
  const { src, unoptimized } = source;
  const frame = heroFrame(image);
  return (
    <figure className={cn(frame.figureClass, className)} style={frame.figureStyle}>
      <a href={src} data-lightbox data-width={image.width} data-height={image.height} style={frame.boxStyle} className={cn(frame.boxClass, mark)}>
        {frame.fit === "wide" ? (
          <MediaImage src={src} unoptimized={unoptimized} alt={image.alt} fill preload sizes={frame.sizes} className={frame.imageClass} />
        ) : (
          <MediaImage src={src} unoptimized={unoptimized} alt={image.alt} width={image.width} height={image.height} preload sizes={frame.sizes} className={frame.imageClass} />
        )}
      </a>
      <HeroCaption image={image} caption={caption} className="mt-2 break-words text-sm leading-5 text-muted-foreground [&_a]:text-link [&_a]:underline" />
    </figure>
  );
}

/** One cell in the key-facts grid. */
export function KeyFact({ label, children, detail, muted }: { label: ReactNode; children: ReactNode; detail?: ReactNode; muted?: boolean }) {
  return (
    <div className="bg-card px-4 py-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className={cn("mt-1 text-[15px] font-semibold leading-6", muted ? "text-muted-foreground" : "text-ink")}>{children}</dd>
      {detail ? <dd className="mt-0.5 text-xs leading-5 text-muted-foreground [&_a]:text-link [&_a]:underline">{detail}</dd> : null}
    </div>
  );
}

export function SectionHeading({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <h2 id={id} className={cn("scroll-mt-[calc(var(--sticky-top)+1rem)] font-display text-2xl font-bold tracking-tight text-ink", className)}>
      {children}
    </h2>
  );
}

/** A small titled box for the sidebar. */
export function SideCard({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-border bg-card p-4", className)}>
      <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function FactTable({ title, rows }: { title: string; rows: Array<{ key: string; label: string; value: Inline[] }> }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <dl className="mt-2 divide-y divide-border border-y border-border text-sm">
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-2">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-foreground [&_a]:text-link [&_a]:underline">
              <InlineContent nodes={row.value} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
