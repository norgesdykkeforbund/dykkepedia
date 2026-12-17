"use client";

import Image from "next/image";
import { useState } from "react";
import { MediaImage } from "@/components/media-image";
import { describeDate, timelineGroups, type TimelinePicture } from "@/lib/checkins/timeline";

const FIRST = 9;

/**
 * A place's pictures by date, newest first: check-in photos, the page's
 * pictures and the old wiki's other pictures of the place. Each opens
 * enlarged (components/lightbox.tsx), within the timeline only.
 */
export function PhotoTimeline({ pictures }: { pictures: TimelinePicture[] }) {
  const [all, setAll] = useState(false);
  if (pictures.length === 0) return null;
  let left = all ? Infinity : FIRST;
  const groups = timelineGroups(pictures).flatMap((group) => {
    if (left <= 0) return [];
    const shown = group.pictures.slice(0, left);
    left -= shown.length;
    return [{ ...group, pictures: shown }];
  });
  return (
    <section aria-labelledby="bilder" data-lightbox-group="bilder">
      <h2 id="bilder" className="scroll-mt-[calc(var(--sticky-top)+1rem)] font-display text-2xl font-bold tracking-tight text-ink">
        Bilder<span className="ml-2 text-base font-semibold text-muted-foreground tabular">{pictures.length}</span>
      </h2>
      <div className="mt-4 space-y-5">
        {groups.map((group) => (
          <section key={group.key} aria-label={group.label}>
            <h3 className="text-sm font-semibold text-muted-foreground tabular">{group.label}</h3>
            <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
              {group.pictures.map((picture) => (
                <li key={picture.key}>
                  <TimelineItem picture={picture} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {pictures.length > FIRST ? (
        <button type="button" onClick={() => setAll(!all)} className="mt-4 h-9 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-ink hover:bg-muted">
          {all ? "Vis færre" : `Vis alle ${pictures.length} bildene`}
        </button>
      ) : null}
    </section>
  );
}

function TimelineItem({ picture }: { picture: TimelinePicture }) {
  const when = describeDate(picture);
  const own = picture.thumb !== null;
  const caption = [when, picture.credit ? `Foto: ${picture.credit}` : null, picture.origin === "archive" ? "Fra arkivet" : null, picture.caption].filter(Boolean).join(" · ");
  return (
    <figure>
      <a
        href={picture.src}
        data-lightbox
        data-width={picture.width}
        data-height={picture.height}
        data-caption={caption}
        // Check-in photos are served by a route that checks the hidden flag; never through the image resizer's 30-day cache.
        {...(own ? { "data-unoptimized": "" } : {})}
        className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-muted"
      >
        {own ? (
          <Image src={picture.thumb!} alt={picture.alt} fill unoptimized className="object-cover" />
        ) : (
          <MediaImage src={picture.src} alt={picture.alt} fill sizes="(min-width: 640px) 240px, 50vw" className="object-cover" />
        )}
      </a>
      <figcaption className="mt-1.5 text-xs leading-5 text-muted-foreground">
        {when ? <span className="block text-ink">{when}</span> : null}
        {picture.credit ? <span className="block">Foto: {picture.credit}</span> : null}
        {picture.origin === "archive" ? <span className="block">Fra arkivet</span> : null}
        {picture.caption ? <span className="line-clamp-2">{picture.caption}</span> : null}
      </figcaption>
    </figure>
  );
}
