"use client";

/**
 * Parts of the page every kind edits the same way: the text in its fixed
 * sections, and the page's picture with its caption.
 */
import { ImageOff, ImagePlus, RotateCcw } from "lucide-react";
import { SECTION_OUTLINES, type SectionAnchors } from "@/lib/doc/page-doc";
import { imageSource } from "@/lib/media-url";
import { cn } from "@/lib/utils";
import { MediaImage } from "@/components/media-image";
import { heroFrame } from "@/components/detail/parts";
import { EDITABLE, LineField, useEdit } from "@/components/edit/edit-context";
import { TextEditor } from "@/components/edit/text-editor";
import { usePictures } from "@/components/edit/picture-panel";

const TALK_PLACEHOLDER = "Første innlegg …";

/**
 * The page's text, one editor per section under its fixed heading, styled as
 * the page shows it. An empty section's heading is greyed: it is left out of
 * the page until something is written in it.
 */
export function SectionsEditor({ talk = false, lead = false, className, anchors }: { talk?: boolean; lead?: boolean; className?: string; anchors?: Record<string, SectionAnchors> }) {
  const { bodyKind: kind, initial, registry, empty } = useEdit();
  const outline = lead ? [{ key: "lead", title: "", hint: "Innledning" }] : SECTION_OUTLINES[kind];
  return (
    <div className={cn("space-y-10", className)}>
      {outline.map((section) => {
        const id = `section:${section.key}`;
        const isEmpty = empty.has(id);
        return (
          <section key={section.key} aria-label={section.title || (talk ? "Diskusjon" : "Tekst")}>
            {section.title ? (
              <h2 id={anchors?.[section.key]?.title} className={cn("mb-3 scroll-mt-[calc(var(--sticky-top)+1rem)] font-display text-2xl font-bold leading-tight tracking-[-0.015em]", isEmpty ? "text-muted-foreground/70" : "text-ink")}>{section.title}</h2>
            ) : null}
            <div className={cn(EDITABLE, "-mx-3")}>
              <TextEditor
                id={id}
                kind={kind}
                variant="section"
                content={initial.get(id)}
                placeholder={talk ? TALK_PLACEHOLDER : section.hint}
                label={lead ? "Innledning" : talk ? "Diskusjon" : section.title || "Tekst"}
                registry={registry}
              />
            </div>
          </section>
        );
      })}
    </div>
  );
}

/**
 * The page's main picture where the page shows it, in the title band and the
 * same shape (components/detail/parts.tsx `heroFrame`): changed («Bytt
 * bilde») or removed, its caption edited under it. Without one (a page that
 * has none, a new page, or the picture removed) a slot of the framed shape
 * offers to add one, and to keep a removed one after all.
 */
export function HeroEditor() {
  const { draft, update, baseImage } = useEdit();
  const pictures = usePictures();
  const image = draft.image;
  const choose = pictures ? () => pictures.open({ kind: "main", choose: (picked) => update({ image: picked }) }) : null;
  const removed = !image && baseImage !== null;
  const frame = image ? heroFrame(image) : null;
  const source = image ? imageSource(image) : null;
  return (
    // A framed picture can be small; its caption field gets room of its own.
    <figure className={frame ? frame.figureClass : "w-72 max-w-full shrink-0"} style={frame?.width ? { width: Math.max(frame.width, 288) } : undefined}>
      {image && frame ? (
        <div className={cn(frame.boxClass, frame.fit === "framed" && "max-w-full")} style={frame.fit === "wide" ? frame.boxStyle : frame.figureStyle}>
          {source ? (
            frame.fit === "wide" ? (
              <MediaImage src={source.src} unoptimized={source.unoptimized} alt={image.alt} fill sizes={frame.sizes} className={frame.imageClass} />
            ) : (
              <MediaImage src={source.src} unoptimized={source.unoptimized} alt={image.alt} width={image.width} height={image.height} sizes={frame.sizes} className={frame.imageClass} />
            )
          ) : null}
          <div className="absolute right-2 top-2 flex flex-wrap justify-end gap-1.5">
            {choose ? (
              <button type="button" onClick={choose} className={HERO_BUTTON}>
                <ImagePlus className="size-3.5" aria-hidden />
                Bytt bilde
              </button>
            ) : null}
            <button type="button" onClick={() => update({ image: null })} className={HERO_BUTTON}>
              <ImageOff className="size-3.5" aria-hidden />
              Fjern bildet
            </button>
          </div>
        </div>
      ) : (
        <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink/20 bg-card/50 p-4 text-center">
          {removed ? <p className="text-sm font-semibold text-ink">Bildet fjernes når du lagrer.</p> : null}
          {choose ? (
            <button type="button" onClick={choose} className={HERO_BUTTON}>
              <ImagePlus className="size-3.5" aria-hidden />
              Legg til hovedbilde
            </button>
          ) : null}
          {removed ? (
            <button type="button" onClick={() => update({ image: baseImage })} className={HERO_BUTTON}>
              <RotateCcw className="size-3.5" aria-hidden />
              Behold bildet
            </button>
          ) : null}
        </div>
      )}
      {image && "upload" in image && image.credit ? <p className="mt-1 text-xs text-muted-foreground">Foto: {image.credit}</p> : null}
      {/* Hidden, not removed, without a picture: keeping a removed one after all brings its caption back as it was typed. */}
      <figcaption className={image ? "mt-2" : "hidden"}>
        <LineField id="imageCaption" label="Bildetekst" hint="Hva viser bildet? Hvem tok det?" editorClassName="prose-sm text-muted-foreground [&_p]:leading-6" />
      </figcaption>
    </figure>
  );
}

const HERO_BUTTON = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card/95 px-2.5 text-xs font-semibold text-ink shadow-sm hover:bg-card";
