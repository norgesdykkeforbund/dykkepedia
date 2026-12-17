"use client";

import { Waves } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useMemo, useState } from "react";
import { MAX_PHOTOS_PER_CHECKIN, osloToday, parseCheckin, photoUrl, type PublicComment } from "@/lib/checkins/rules";
import { checkinPictures, describeDate, normalizeWhen, type TimelinePicture } from "@/lib/checkins/timeline";
import { cn } from "@/lib/utils";
import { CheckinFields, CheckinSummary, EMPTY_DIVE, type DiveDraft } from "@/components/community/checkin-fields";
import { PhotoTimeline } from "@/components/community/photo-timeline";
import { AddPhotosButton, PhotoDraftList } from "@/components/upload/photo-picker";
import { sendPhoto, usePhotoDrafts } from "@/components/upload/use-photo-drafts";

const MAX_BODY = 2000;
const when = new Intl.DateTimeFormat("nb-NO", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Oslo" });

type Props = {
  slug: string;
  /** Dive sites and wrecks: comments can be check-ins, and the photo timeline is shown. */
  checkins?: boolean;
  /** The page's own and the archive's pictures, for the timeline. */
  pictures?: TimelinePicture[];
};

/**
 * Comments on a place: read by everyone, written by anyone, deleted by
 * their writer. On dive sites and wrecks a comment can carry photos and the
 * dive's facts (a check-in), and the place's photo timeline comes first.
 */
export function Comments({ slug, checkins = false, pictures = [] }: Props) {
  const url = `/api/pages/${encodeURIComponent(slug)}/kommentarer`;
  const ids = { author: useId(), body: useId(), trap: useId() };
  const [comments, setComments] = useState<PublicComment[] | null>(null);
  const [author, setAuthor] = useState("");
  const [body, setBody] = useState("");
  const [trap, setTrap] = useState("");
  const [dive, setDive] = useState<DiveDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photos = usePhotoDrafts({ max: MAX_PHOTOS_PER_CHECKIN });

  useEffect(() => {
    let live = true;
    fetch(url, { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<{ comments: PublicComment[] }>) : { comments: [] }))
      .then((data) => live && setComments(data.comments))
      .catch(() => live && setComments([]));
    return () => {
      live = false;
    };
  }, [url]);

  // A link to one comment (#kommentar-12, from /moderering) finds it only once the comments are in.
  const loaded = comments !== null;
  useEffect(() => {
    if (loaded && window.location.hash.startsWith("#kommentar-")) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [loaded]);

  const today = osloToday();
  const photoDate = photos.drafts.map((draft) => normalizeWhen(draft.photo?.facts.takenAt)?.slice(0, 10)).find(Boolean) ?? null;
  const defaultDate = photoDate && photoDate <= today ? photoDate : today;
  const timeline = useMemo(() => [...checkinPictures(comments ?? []), ...pictures], [comments, pictures]);

  // Adding the first photo opens the dive facts, dated from the photo.
  const photoCount = photos.drafts.length;
  useEffect(() => {
    if (photoCount > 0) setDive((current) => current ?? EMPTY_DIVE);
  }, [photoCount]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const hasPhotos = photos.drafts.length > 0;
    if (!hasPhotos && body.trim().length < 2) return setError("Skriv en kommentar.");
    if (photos.drafts.some((draft) => draft.status === "preparing")) return setError("Vent til bildene er klare.");
    if (photos.drafts.some((draft) => !draft.photo)) return setError("Fjern bildene som ikke kunne åpnes.");
    if (photos.drafts.some((draft) => !(draft.credit ?? author).trim())) return setError("Skriv hvem som tok hvert bilde (Foto).");
    const checkin = dive ? parseCheckin({ ...dive, divedOn: dive.divedOn ?? defaultDate }, today) : null;
    if (typeof checkin === "string") return setError(checkin);

    setBusy(true);
    setError(null);
    try {
      const photoIds = await photos.uploadAll((draft, credit, onProgress) => sendPhoto(`/api/pages/${encodeURIComponent(slug)}/bilder`, draft, credit, onProgress), author);
      if (!photoIds) throw new Error("Ikke alle bildene ble lastet opp. Se over dem og prøv igjen.");
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ author, body, website: trap, photos: photoIds, checkin }),
      });
      const data = (await response.json()) as { comment?: PublicComment; error?: string };
      if (!response.ok || !data.comment) throw new Error(data.error ?? "Kunne ikke sende kommentaren.");
      setComments((current) => [...(current ?? []), data.comment!]);
      setBody("");
      setDive(null);
      photos.reset();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Kunne ikke sende kommentaren.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    const response = await fetch(`${url}?id=${id}`, { method: "DELETE" });
    if (response.ok) setComments((current) => (current ?? []).filter((comment) => comment.id !== id));
    else setError(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "Kunne ikke slette kommentaren.");
  };

  const working = busy || photos.busy;

  return (
    <>
      {checkins ? <PhotoTimeline pictures={timeline} /> : null}
      <section aria-labelledby="kommentarer">
        <h2 id="kommentarer" className="scroll-mt-[calc(var(--sticky-top)+1rem)] font-display text-2xl font-bold tracking-tight text-ink">
          Kommentarer{comments && comments.length > 0 ? <span className="ml-2 text-base font-semibold text-muted-foreground tabular">{comments.length}</span> : null}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Ferske erfaringer som sikt og forhold. Varig informasjon hører hjemme i teksten over.</p>

        {comments === null ? (
          <p className="mt-4 text-sm text-muted-foreground">Henter kommentarer …</p>
        ) : comments.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Ingen kommentarer ennå.</p>
        ) : (
          <ol className="mt-4 divide-y divide-border border-y border-border">
            {comments.map((comment) => (
              <li key={comment.id} id={`kommentar-${comment.id}`} className="scroll-mt-[calc(var(--sticky-top)+1rem)] py-3">
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-semibold text-ink">{comment.author ?? "Anonym"}</span>
                  <time dateTime={comment.createdAt} className="text-xs text-muted-foreground tabular">
                    {when.format(new Date(comment.createdAt))}
                  </time>
                  {comment.mine ? (
                    <button type="button" onClick={() => remove(comment.id)} className="ml-auto text-xs font-semibold text-danger-ink hover:underline">
                      Slett
                    </button>
                  ) : null}
                </p>
                {comment.checkin ? <CheckinSummary checkin={comment.checkin} /> : null}
                {comment.body ? <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-7">{comment.body}</p> : null}
                {comment.photos.length > 0 ? <CommentPhotos comment={comment} /> : null}
              </li>
            ))}
          </ol>
        )}

        <form onSubmit={send} className="mt-6 grid gap-3">
          <div className="grid gap-1">
            <label htmlFor={ids.body} className="text-sm font-semibold text-ink">
              Skriv en kommentar
            </label>
            <textarea
              id={ids.body}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={3}
              maxLength={MAX_BODY}
              placeholder="Dykket her i går: 8 m sikt, mye sei ved kanten."
              className="resize-y rounded-lg border border-border bg-card p-3 text-[15px] focus:border-ring focus:outline-none"
            />
            {body.length > MAX_BODY - 200 ? <p className="text-right text-xs text-muted-foreground tabular">{MAX_BODY - body.length} tegn igjen</p> : null}
          </div>
          {checkins ? (
            <>
              <div className="flex flex-wrap gap-2">
                <AddPhotosButton photos={photos} disabled={busy} />
                {dive ? null : (
                  <button type="button" onClick={() => setDive(EMPTY_DIVE)} disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-ink hover:bg-muted disabled:opacity-50">
                    <Waves className="size-4" aria-hidden />
                    Legg til dykkeinfo
                  </button>
                )}
              </div>
              {dive ? <CheckinFields value={dive} defaultDate={defaultDate} today={today} onChange={setDive} onRemove={() => setDive(null)} disabled={busy} /> : null}
              <PhotoDraftList photos={photos} defaultCredit={author} disabled={busy} />
            </>
          ) : null}
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-0 flex-1 gap-1">
              <label htmlFor={ids.author} className="text-xs font-semibold text-muted-foreground">
                Navn {photos.drafts.length > 0 ? "(også som fotograf)" : "(valgfritt)"}
              </label>
              <input
                id={ids.author}
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                maxLength={60}
                autoComplete="nickname"
                className="h-10 rounded-lg border border-border bg-card px-3 text-sm focus:border-ring focus:outline-none"
              />
            </div>
            <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
              <label htmlFor={ids.trap}>Ikke fyll ut</label>
              <input id={ids.trap} tabIndex={-1} autoComplete="off" value={trap} onChange={(event) => setTrap(event.target.value)} />
            </div>
            <button type="submit" disabled={working} className={cn("h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50")}>
              {busy ? (photos.drafts.some((draft) => draft.status === "uploading") ? "Laster opp …" : "Sender …") : "Send"}
            </button>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-danger-ink">
              {error}
            </p>
          ) : null}
        </form>
      </section>
    </>
  );
}

/** A check-in's photos, small; each opens enlarged among this comment's photos. */
function CommentPhotos({ comment }: { comment: PublicComment }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-2" data-lightbox-group={`kommentar-${comment.id}`}>
      {comment.photos.map((photo) => {
        const taken = describeDate({ date: normalizeWhen(photo.takenAt), dateKind: "taken" });
        return (
          <li key={photo.id}>
            <figure>
              <a
                href={photoUrl(photo.id, "stor")}
                data-lightbox
                data-unoptimized
                data-width={photo.width}
                data-height={photo.height}
                data-caption={[taken, `Foto: ${photo.photographer}`].filter(Boolean).join(" · ")}
                className="relative block h-24 overflow-hidden rounded-md bg-muted"
                style={{ aspectRatio: `${photo.smallWidth} / ${photo.smallHeight}` }}
              >
                <Image src={photoUrl(photo.id, "liten")} alt={comment.body.slice(0, 120)} fill unoptimized className="object-cover" />
              </a>
              <figcaption className="sr-only">Foto: {photo.photographer}</figcaption>
            </figure>
          </li>
        );
      })}
    </ul>
  );
}
