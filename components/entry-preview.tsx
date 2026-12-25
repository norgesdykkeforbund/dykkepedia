import { ArrowRight, Navigation, X } from "lucide-react";
import type { HTMLAttributes } from "react";
import type { EntrySummary } from "@/lib/content/types";
import { formatDate } from "@/lib/format";
import { formatDistanceKm } from "@/lib/geo";
import { imageSource } from "@/lib/media-url";
import { cn } from "@/lib/utils";
import { EntryMeta } from "@/components/entry-meta";
import Link, { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { MediaImage } from "@/components/media-image";
import { KindBadge, TagBadge } from "@/components/ui";

const WARNING_TAGS = ["diving_banned", "not_diveable", "not_found", "closed"] as const;

/**
 * A short card for one place on the big map: beside a marker while it or its
 * list row is hovered (no `onClose`, no buttons), and, with buttons, after a
 * tap on a marker or when a link names a place with `?sted=`. The whole card
 * is a link to the page: the title link stretches over it, and the buttons sit
 * above it. The caller positions it through `className`; other attributes
 * (pointer handlers) go on the card.
 */
export function EntryPreview({
  entry,
  distanceKm,
  popularity,
  onClose,
  className,
  ...rest
}: {
  entry: EntrySummary;
  popularity?: string;
  distanceKm: number | null;
  /** Without it the card is a hover preview: no close button and no buttons. */
  onClose?: () => void;
  className?: string;
} & Omit<HTMLAttributes<HTMLElement>, "className">) {
  const warnings = entry.tags.filter((tag) => (WARNING_TAGS as readonly string[]).includes(tag));
  const href = `/wiki/${encodeURIComponent(entry.slug)}`;
  const image = !popularity && entry.image ? imageSource(entry.image, "liten") : null;
  const updated = formatDate(entry.updatedAt);

  return (
    <article
      data-place-card
      {...rest}
      className={cn("relative overflow-y-auto rounded-2xl border border-border bg-card shadow-float", className)}
      aria-label={entry.title}
    >
      <div className="flex gap-3 p-3 sm:block sm:p-0">
        {image ? (
          <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-muted sm:aspect-[16/9] sm:size-auto sm:w-full sm:rounded-none sm:rounded-t-2xl">
            <MediaImage src={image.src} unoptimized={image.unoptimized} alt={entry.image!.alt || entry.title} fill sizes="(min-width: 640px) 360px, 96px" className="object-cover" />
          </div>
        ) : null}
        <div className="min-w-0 flex-1 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-display text-xl font-bold leading-tight text-ink">
              <HoverPrefetchLink href={href} className="text-ink no-underline after:absolute after:inset-0 after:content-[''] hover:underline">
                {entry.title}
              </HoverPrefetchLink>
            </h2>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="relative -mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full hover:bg-muted"
                aria-label="Lukk"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <KindBadge kind={entry.kind} />
            <span>
              {[entry.region.municipality, entry.region.county].filter(Boolean).join(", ")}
              {distanceKm !== null ? ` · ${formatDistanceKm(distanceKm)} unna` : null}
            </span>
          </p>
          {popularity && <p className="mt-2 text-sm font-semibold text-link">{popularity}</p>}
          <EntryMeta entry={entry} className="mt-2" />
          {warnings.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {warnings.map((tag) => (
                <TagBadge key={tag} tag={tag} />
              ))}
            </div>
          ) : null}
          {entry.excerpt ? <p className="mt-2 line-clamp-4 hidden text-sm leading-6 text-foreground/85 sm:block">{entry.excerpt}</p> : null}
          {updated ? <p className="mt-2 text-xs text-muted-foreground">Sist oppdatert {updated}</p> : null}
          {onClose ? (
            <div className="relative mt-3 flex gap-2">
              <Link href={href} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground no-underline hover:bg-primary/90">
                Åpne <ArrowRight className="size-4" aria-hidden />
              </Link>
              {entry.lat !== null && entry.lon !== null ? (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${entry.lat},${entry.lon}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold text-foreground no-underline hover:bg-muted"
                >
                  <Navigation className="size-4" aria-hidden />
                  Google Maps
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
