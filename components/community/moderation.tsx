"use client";

import Link from "@/components/hover-prefetch-link";
import { type ReactNode, useEffect, useState } from "react";
import { FeedbackModeration } from "@/components/community/feedback-moderation";
import type { ModeratedComment } from "@/lib/community";
import type { ModeratedPhoto } from "@/lib/checkins/store";
import type { ModeratedPagePicture } from "@/lib/page-pictures";
import { cn } from "@/lib/utils";
import { CheckinSummary } from "@/components/community/checkin-fields";

import { ClaimReview } from "@/components/accounts/claim-review";
const when = new Intl.DateTimeFormat("nb-NO", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Oslo" });

export function Moderation() {
  const [comments, setComments] = useState<ModeratedComment[] | null>(null);
  const [pictures, setPictures] = useState<ModeratedPagePicture[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    const response = await fetch("/api/moderering");
    const data = (await response.json().catch(() => ({}))) as { comments?: ModeratedComment[]; pictures?: ModeratedPagePicture[]; error?: string };
    if (!response.ok || !data.comments) {
      setComments(null);
      return setError(data.error ?? "Kunne ikke hente kommentarene.");
    }
    setComments(data.comments);
    setPictures(data.pictures ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const send = async (body: { id: number } | { photo: number } | { pagePicture: number }, hidden: boolean) => {
    const response = await fetch("/api/moderering", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, hidden }),
    });
    if (!response.ok) setError(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "Kunne ikke endre.");
    return response.ok;
  };

  const toggle = async (comment: ModeratedComment) => {
    if (await send({ id: comment.id }, !comment.hidden)) setComments((current) => (current ?? []).map((item) => (item.id === comment.id ? { ...item, hidden: !comment.hidden } : item)));
  };

  const togglePhoto = async (comment: ModeratedComment, photo: ModeratedPhoto) => {
    if (!(await send({ photo: photo.id }, !photo.hidden))) return;
    setComments((current) =>
      (current ?? []).map((item) => (item.id === comment.id ? { ...item, photos: item.photos.map((entry) => (entry.id === photo.id ? { ...entry, hidden: !photo.hidden } : entry)) } : item))
    );
  };

  const togglePicture = async (picture: ModeratedPagePicture) => {
    if (await send({ pagePicture: picture.id }, !picture.hidden)) setPictures((current) => current.map((item) => (item.id === picture.id ? { ...item, hidden: !picture.hidden } : item)));
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6">
      <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Moderering</h1>
      <ClaimReview />
      {comments !== null ? <FeedbackModeration /> : null}
      {comments !== null ? <h2 className="mt-10 font-display text-2xl font-bold tracking-tight text-ink">Kommentarer</h2> : null}
      <p className="mt-2 text-sm text-muted-foreground">De nyeste kommentarene. Skjulte kommentarer og bilder vises ikke på sidene, men kan vises igjen.</p>

      {comments === null ? null : comments.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">Ingen kommentarer ennå.</p>
      ) : (
        <ol className="mt-6 divide-y divide-border border-y border-border">
          {comments.map((comment) => (
            <li key={comment.id} className="py-3">
              <div className={cn(comment.hidden && "opacity-60")}>
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <Link href={`/wiki/${encodeURIComponent(comment.slug)}#kommentar-${comment.id}`} className="font-semibold text-link underline">
                    {comment.slug.replaceAll("_", " ")}
                  </Link>
                  <span className="text-ink">{comment.author ?? "Anonym"}</span>
                  <span className="text-xs text-muted-foreground tabular">{when.format(new Date(comment.createdAt))}</span>
                  {comment.hidden ? <span className="rounded bg-muted px-1.5 text-xs font-semibold">Skjult</span> : null}
                  <button type="button" onClick={() => toggle(comment)} className="ml-auto h-8 rounded-lg border border-border bg-card px-3 text-xs font-semibold hover:bg-muted">
                    {comment.hidden ? "Vis igjen" : "Skjul"}
                  </button>
                </p>
                {comment.checkin ? <CheckinSummary checkin={comment.checkin} /> : null}
                {comment.body ? <p className="mt-1 whitespace-pre-line break-words text-sm leading-6">{comment.body}</p> : null}
              </div>
              {comment.photos.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-3">
                  {comment.photos.map((photo) => (
                    <li key={photo.id}>
                      <PhotoCard photo={photo} onToggle={() => togglePhoto(comment, photo)} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ol>
      )}
      {comments !== null ? <PagePictures pictures={pictures} onToggle={togglePicture} /> : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The newest pictures put into pages in the editor, each of which can be hidden; the page is then shown without it. */
function PagePictures({ pictures, onToggle }: { pictures: ModeratedPagePicture[]; onToggle: (picture: ModeratedPagePicture) => void }) {
  return (
    <section>
      <h2 className="mt-10 font-display text-2xl font-bold tracking-tight text-ink">Bilder i sidene</h2>
      <p className="mt-2 text-sm text-muted-foreground">De nyeste bildene lagt inn i sidene. Et skjult bilde forsvinner fra siden. Vises det igjen, kommer det tilbake, så sant ingen har lagret siden i mellomtiden.</p>
      {pictures.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Ingen bilder ennå.</p>
      ) : (
        <ul className="mt-4 flex flex-wrap gap-3">
          {pictures.map((picture) => (
            <li key={picture.id}>
              <PhotoCard photo={picture} page onToggle={() => onToggle(picture)}>
                <Link href={`/wiki/${encodeURIComponent(picture.slug)}`} className="block font-semibold text-link underline">
                  {picture.slug.replaceAll("_", " ")}
                </Link>
                <span className="block tabular">{when.format(new Date(picture.createdAt))}</span>
                {picture.saved ? null : <span className="block">Ikke lagret i siden ennå</span>}
              </PhotoCard>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type CardPhoto = Pick<ModeratedPhoto, "id" | "smallWidth" | "smallHeight" | "photographer" | "gpsKept" | "hidden">;

/** One check-in photo or page picture, fetched with the admin session (hidden ones are not served publicly). A click shows the large copy, which visitors see enlarged. */
function PhotoCard({ photo, page = false, onToggle, children }: { photo: CardPhoto; page?: boolean; onToggle: () => void; children?: ReactNode }) {
  const [large, setLarge] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let made: string | null = null;
    let live = true;
    const query = [page ? "side=1" : null, large ? "stor=1" : null].filter(Boolean).join("&");
    fetch(`/api/moderering/bilder/${photo.id}${query ? `?${query}` : ""}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => {
        if (!blob || !live) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [photo.id, large, page]);
  return (
    <figure className={cn("w-40", large && "w-full max-w-md")}>
      <button type="button" onClick={() => setLarge(!large)} aria-label={large ? "Vis lite bilde" : "Vis stort bilde"} className={cn("block w-full overflow-hidden rounded-md bg-muted", photo.hidden && "opacity-50 grayscale")} style={{ aspectRatio: `${photo.smallWidth} / ${photo.smallHeight}` }}>
        {/* A blob URL fetched with the admin session: nothing for the image resizer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="" className="size-full object-cover" /> : null}
      </button>
      <figcaption className="mt-1 text-xs leading-5 text-muted-foreground">
        {children}
        <span className="block">Foto: {photo.photographer}</span>
        {photo.gpsKept ? <span className="block">Med GPS-posisjon</span> : null}
        <span className="mt-1 flex items-center gap-2">
          {photo.hidden ? <span className="rounded bg-muted px-1.5 font-semibold text-ink">Skjult</span> : null}
          <button type="button" onClick={onToggle} className="h-7 rounded-md border border-border bg-card px-2 font-semibold text-ink hover:bg-muted">
            {photo.hidden ? "Vis bildet" : "Skjul bildet"}
          </button>
        </span>
      </figcaption>
    </figure>
  );
}
