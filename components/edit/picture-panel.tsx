"use client";

/**
 * Pictures for the text being edited, in one panel: chosen from the archive
 * (components/edit/archive-picker.tsx), or uploaded with the check-ins'
 * upload (components/upload/) where the page can take uploads, stored as
 * page pictures (POST /api/pages/:slug/sidebilder, lib/page-pictures.ts).
 * One picture goes in where the cursor stands, more as a gallery; or they
 * join a gallery, or take the place of a picture («Bytt bilde»). Uploads
 * show at once (served to the uploader until the page is saved) and become
 * part of the page when it is saved; pictures never saved are swept after
 * a day.
 */
import type { Editor } from "@tiptap/core";
import { X } from "lucide-react";
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ArchiveEntry } from "@/lib/archive-pictures";
import type { ImageInfo } from "@/lib/content/types";
import type { Block, ImageRef } from "@/lib/doc/model";
import { MAX_PHOTOS_PER_CHECKIN } from "@/lib/checkins/rules";
import { photoForm, postForm } from "@/lib/upload/send";
import { cn } from "@/lib/utils";
import { ArchivePicker, archiveImage } from "@/components/edit/archive-picker";
import { AddPhotosButton, PhotoDraftList } from "@/components/upload/photo-picker";
import { type UploadOne, usePhotoDrafts } from "@/components/upload/use-photo-drafts";

/** Where the pictures go: into a text at its cursor, onto the end of a gallery, or in place of one picture. */
export type PictureTarget =
  | { kind: "insert"; editor: Editor }
  | { kind: "gallery"; append: (images: ImageRef[]) => void }
  | { kind: "replace"; replace: (image: ImageRef) => void }
  | { kind: "main"; choose: (image: ImageInfo) => void };

export type Pictures = { open: (target: PictureTarget) => void };

const PicturesContext = createContext<Pictures | null>(null);

/** The picture panel, where the page being edited can have pictures; null elsewhere (a discussion). */
export function usePictures() {
  return useContext(PicturesContext);
}

export function PicturesProvider({ pictures, children }: { pictures: Pictures | null; children: ReactNode }) {
  return <PicturesContext.Provider value={pictures}>{children}</PicturesContext.Provider>;
}

/**
 * The panel for page `slug`: `pictures.open(target)` shows it, for the
 * toolbar and the picture cards in the text (through `usePictures`).
 * `enabled`: the page can have pictures at all (not a discussion);
 * `uploads`: it can take uploads too.
 */
export function usePicturePanel({ slug, enabled, uploads }: { slug: string | null; enabled: boolean; uploads: boolean }): { pictures: Pictures | null; panel: ReactNode } {
  const [target, setTarget] = useState<PictureTarget | null>(null);
  const pictures = useMemo<Pictures | null>(() => (enabled ? { open: setTarget } : null), [enabled]);
  // On the body, above the site header and the maps: on a phone the panel is a tall sheet.
  return { pictures, panel: pictures && target ? createPortal(<PicturePanel slug={slug} uploads={uploads && slug !== null} target={target} onClose={() => setTarget(null)} />, document.body) : null };
}

/** A picture from the panel as the page's main picture; its description is written from the caption when the page is saved (lib/doc/edit-state.ts). */
function mainPicture(image: ImageRef): ImageInfo {
  const size = { width: image.width ?? 0, height: image.height ?? 0 };
  return image.upload ? { upload: image.upload, credit: image.credit ?? "", ...size, alt: "" } : { src: image.src ?? "", ...size, alt: "" };
}

/** A single picture goes in on the right with its caption under it, as most pictures on the pages do; the card changes it. */
function placeImages(target: PictureTarget, images: ImageRef[]) {
  if (images.length === 0) return;
  if (target.kind === "gallery") target.append(images);
  else if (target.kind === "replace") target.replace(images[0]);
  else if (target.kind === "main") target.choose(mainPicture(images[0]));
  else {
    const block: Block = images.length === 1 ? { type: "image", image: images[0], float: "right", framed: true } : { type: "gallery", images };
    target.editor.chain().focus().insertContent({ type: "locked", attrs: { block } }).run();
  }
}

const TITLE: Record<PictureTarget["kind"], string> = {
  insert: "Legg inn bilder",
  gallery: "Legg til bilder i galleriet",
  replace: "Bytt bilde",
  main: "Hovedbilde",
};

const HINT: Partial<Record<PictureTarget["kind"], string>> = {
  replace: "Bildeteksten beholdes.",
  main: "Vises også på kartet og i oversikten.",
};

const ACTION: Record<PictureTarget["kind"], string> = { insert: "Sett inn", gallery: "Legg til", replace: "Bytt", main: "Bruk bildet" };

type Tab = "upload" | "archive";

function PicturePanel({ slug, uploads, target, onClose }: { slug: string | null; uploads: boolean; target: PictureTarget; onClose: () => void }) {
  const ids = { title: useId(), tabs: useId() };
  // One picture takes another's place, or becomes the main picture; more go into the text as a gallery.
  const single = target.kind === "replace" || target.kind === "main";
  const [tab, setTab] = useState<Tab>(uploads ? "upload" : "archive");
  // The archive is fetched the first time its tab shows; the upload's choices stay while the other tab is open.
  const [seen, setSeen] = useState<ReadonlySet<Tab>>(() => new Set([uploads ? "upload" : "archive"]));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const done = (images: ImageRef[]) => {
    placeImages(target, images);
    onClose();
  };
  const show = (next: Tab) => {
    setTab(next);
    setSeen((current) => (current.has(next) ? current : new Set([...current, next])));
  };

  return (
    <div className="fixed inset-0 z-[1300] flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" onClick={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={ids.title} className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-card shadow-float sm:rounded-2xl">
        <div className="px-4 pt-4 sm:px-5 sm:pt-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id={ids.title} className="font-display text-xl font-bold text-ink">
                {TITLE[target.kind]}
              </h2>
              {HINT[target.kind] && <p className="mt-1 text-sm text-muted-foreground">{HINT[target.kind]}</p>}
            </div>
            <button type="button" onClick={onClose} disabled={busy} className="-m-1 grid size-9 shrink-0 place-items-center rounded-lg hover:bg-muted disabled:opacity-40" aria-label="Lukk">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {uploads ? (
            <div role="tablist" aria-label="Hvor bildene kommer fra" className="mt-4 flex gap-1 border-b border-border">
              {(
                [
                  ["upload", "Last opp"],
                  ["archive", "Fra bildearkivet"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`${ids.tabs}-${key}`}
                  aria-selected={tab === key}
                  aria-controls={`${ids.tabs}-${key}-panel`}
                  disabled={busy}
                  onClick={() => show(key)}
                  className={cn("-mb-px h-10 border-b-2 px-3 text-sm font-semibold", tab === key ? "border-primary text-ink" : "border-transparent text-muted-foreground hover:text-ink")}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {uploads && seen.has("upload") ? (
          <div role="tabpanel" id={`${ids.tabs}-upload-panel`} aria-labelledby={`${ids.tabs}-upload`} className={cn("min-h-0 flex-1 flex-col", tab === "upload" ? "flex" : "hidden")}>
            <UploadTab slug={slug!} single={single} action={ACTION[target.kind]} onBusy={setBusy} onDone={done} onCancel={onClose} />
          </div>
        ) : null}
        {seen.has("archive") ? (
          <div role={uploads ? "tabpanel" : undefined} id={`${ids.tabs}-archive-panel`} aria-labelledby={uploads ? `${ids.tabs}-archive` : undefined} className={cn("min-h-0 flex-1 flex-col", tab === "archive" ? "flex" : "hidden")}>
            <ArchiveTab slug={slug} single={single} action={ACTION[target.kind]} onDone={done} onCancel={onClose} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Footer({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-4 py-3 sm:px-5">{children}</div>;
}

const cancelClass = "h-10 rounded-lg px-3 text-sm font-semibold text-ink hover:bg-muted disabled:opacity-40";
const actionClass = "h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50";

function ArchiveTab({ slug, single, action, onDone, onCancel }: { slug: string | null; single: boolean; action: string; onDone: (images: ImageRef[]) => void; onCancel: () => void }) {
  const [chosen, setChosen] = useState<ArchiveEntry[]>([]);
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
        <ArchivePicker slug={slug} multiple={!single} chosen={chosen} onChange={setChosen} />
      </div>
      <Footer>
        {chosen.length > 1 ? <span className="mr-auto text-sm text-muted-foreground">Galleri · {chosen.length} bilder</span> : null}
        <button type="button" onClick={onCancel} className={cancelClass}>
          Avbryt
        </button>
        <button type="button" onClick={() => onDone(chosen.map(archiveImage))} disabled={chosen.length === 0} className={actionClass}>
          {action}
        </button>
      </Footer>
    </>
  );
}

function UploadTab({
  slug,
  single,
  action,
  onBusy,
  onDone,
  onCancel,
}: {
  slug: string;
  single: boolean;
  action: string;
  onBusy: (busy: boolean) => void;
  onDone: (images: ImageRef[]) => void;
  onCancel: () => void;
}) {
  const ids = { credit: useId() };
  const photos = usePhotoDrafts({ max: single ? 1 : MAX_PHOTOS_PER_CHECKIN });
  const [credit, setCredit] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sizes = useRef(new Map<number, { width: number; height: number }>());
  const busy = sending || photos.busy;

  useEffect(() => onBusy(busy), [busy, onBusy]);

  const upload: UploadOne = async (draft, name, onProgress) => {
    let result;
    try {
      result = await postForm<{ photo?: { id: number; width: number; height: number } }>(
        `/api/pages/${encodeURIComponent(slug)}/sidebilder`,
        photoForm(draft.photo, name, draft.keepGps && draft.photo.facts.gps !== null),
        onProgress
      );
    } catch {
      throw new Error("Fikk ikke kontakt med serveren. Prøv igjen.");
    }
    const photo = result.data?.photo;
    if (!result.ok || !photo) throw new Error(result.data?.error ?? "Kunne ikke laste opp bildet.");
    sizes.current.set(photo.id, { width: photo.width, height: photo.height });
    return photo.id;
  };

  const send = async () => {
    setError(null);
    if (photos.drafts.length === 0) return setError("Velg minst ett bilde.");
    setSending(true);
    const uploaded = await photos.uploadAll(upload, credit);
    setSending(false);
    if (!uploaded) return;
    // The ids come in the list's order. The «Foto» name and size are shown until saving, which takes them from the stored picture.
    const images: ImageRef[] = uploaded.map((id, index) => ({ file: `side-${id}.jpg`, upload: id, ...sizes.current.get(id), credit: (photos.drafts[index]?.credit ?? credit).trim() }));
    photos.reset();
    onDone(images);
  };

  return (
    <>
      <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto px-4 py-4 sm:px-5">
        <div className="grid gap-1">
          <label htmlFor={ids.credit} className="text-sm font-semibold text-ink">
            Foto
          </label>
          <input
            id={ids.credit}
            value={credit}
            onChange={(event) => setCredit(event.target.value)}
            maxLength={60}
            placeholder={single ? "Hvem tok bildet?" : "Hvem tok bildene?"}
            className="h-10 rounded-lg border border-border bg-background px-3 text-sm focus:border-ring focus:outline-none"
          />
        </div>
        <div>
          <AddPhotosButton photos={photos} label={single ? "Velg bilde" : "Velg bilder"} disabled={sending} />
        </div>
        <PhotoDraftList photos={photos} defaultCredit={credit} disabled={sending} />
        {error ? (
          <p role="alert" className="text-sm text-danger-ink">
            {error}
          </p>
        ) : null}
      </div>
      <Footer>
        <button type="button" onClick={onCancel} disabled={busy} className={cancelClass}>
          Avbryt
        </button>
        <button type="button" onClick={() => void send()} disabled={busy || photos.drafts.length === 0} className={actionClass}>
          {sending ? "Laster opp …" : action}
        </button>
      </Footer>
    </>
  );
}
