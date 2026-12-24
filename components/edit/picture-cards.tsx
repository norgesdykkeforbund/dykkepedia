"use client";

/**
 * Pictures in the text being edited, as cards (docs/full-editing.md): a
 * picture's placement (Til høyre, Til venstre, Full bredde), its caption in
 * a small editor of its own with the toolbar's formatting, a description for
 * screen readers, and «Bytt bilde»; a gallery's pictures added, removed,
 * reordered and captioned, and the text under it. The pictures come from the
 * picture panel (components/edit/picture-panel.tsx).
 *
 * Every change is read against the block as the text holds it now, so a
 * card never writes back an older version of itself. Every change, typing in
 * a caption included, goes into the section's undo history: the block is one
 * value, so undoing an earlier change would otherwise also take back what was
 * typed after it.
 */
import type { Editor, JSONContent } from "@tiptap/core";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, GripVertical, ImagePlus, ListOrdered, MoveHorizontal, Replace, Trash2, X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ImageRef, Inline } from "@/lib/doc/model";
import { PLACEMENTS, placementOf, replacedImage, withAlt, withCaption } from "@/lib/doc/picture-edits";
import { type LockedBlock, captionFromTiptap, captionToTiptap } from "@/lib/doc/tiptap";
import { imageSource } from "@/lib/media-url";
import { cn } from "@/lib/utils";
import { EDITABLE, useEdit } from "@/components/edit/edit-context";
import { fileOf } from "@/components/edit/archive-picker";
import { usePictures } from "@/components/edit/picture-panel";
import { type Registry, TextEditor } from "@/components/edit/text-editor";
import { MediaImage } from "@/components/media-image";
import { WikiContent } from "@/components/wiki-content";

type ImageBlock = Extract<LockedBlock, { type: "image" }>;
type GalleryBlock = Extract<LockedBlock, { type: "gallery" }>;

/** Change the block in the text; null removes it. `history: false` keeps the change out of the section's undo. */
export function useBlockUpdate({ editor, getPos }: Pick<ReactNodeViewProps, "editor" | "getPos">) {
  return useCallback(
    (change: (block: LockedBlock) => LockedBlock | null, history = true) => {
      const pos = getPos();
      if (typeof pos !== "number") return;
      const node = editor.state.doc.nodeAt(pos);
      const current = node?.type.name === "locked" ? (node.attrs.block as LockedBlock | null) : null;
      if (!node || !current) return;
      const next = change(current);
      if (next === current) return;
      // setNodeMarkup replaces the node (it holds no content), so the step has a range and the history groups a burst of typing into one undo, as in text; an attribute step has none, and each key would be undone on its own.
      const tr = next ? editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, block: next }) : editor.state.tr.delete(pos, pos + node.nodeSize);
      if (!history) tr.setMeta("addToHistory", false);
      editor.view.dispatch(tr);
    },
    [editor, getPos]
  );
}

const headerButton = "inline-flex h-7 items-center gap-1 rounded px-2 font-semibold text-link hover:bg-muted";

/** The frame every block in the text gets: a handle to drag it by, its name, its own buttons and Fjern. */
export function BlockFrame({ label, selected, editor, onRemove, actions, children }: { label: ReactNode; selected: boolean; editor: Editor; onRemove: () => void; actions?: ReactNode; children: ReactNode }) {
  return (
    <NodeViewWrapper className={cn("not-prose group relative my-5 rounded-xl border border-border bg-card", selected && editor.isFocused && "ring-2 ring-accent")}>
      <div contentEditable={false} className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-1.5 text-xs text-muted-foreground">
        {editor.isEditable ? (
          <span data-drag-handle draggable className="grid size-7 cursor-grab place-items-center rounded hover:bg-muted active:cursor-grabbing" title="Dra for å flytte" aria-label="Dra for å flytte">
            <GripVertical className="size-4" aria-hidden />
          </span>
        ) : null}
        <span className="mr-auto font-semibold text-ink">{label}</span>
        {editor.isEditable ? (
          <>
            {actions}
            <button type="button" onClick={onRemove} className="inline-flex h-7 items-center gap-1 rounded px-2 font-semibold text-danger-ink hover:bg-danger-soft">
              <Trash2 className="size-3.5" aria-hidden />
              Fjern
            </button>
          </>
        ) : null}
      </div>
      {children}
    </NodeViewWrapper>
  );
}

/**
 * A caption in an editor of its own (one line, with links, bold, italic and
 * sources from the toolbar). It follows the block when the block changes
 * from outside, such as an undo in the section.
 */
export function CaptionField({
  caption,
  label,
  placeholder,
  onChange,
  bare = false,
}: {
  caption: Inline[] | undefined;
  label: string;
  placeholder: string;
  onChange: (caption: Inline[] | undefined) => void;
  /** Under a picture, as the page's caption: no label beside it (the editor is still named by it). */
  bare?: boolean;
}) {
  const { kind, registry } = useEdit();
  const id = `caption:${useId()}`;
  const editorRef = useRef<Editor | null>(null);
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  const [content] = useState<JSONContent>(() => captionToTiptap(caption));
  const known = useRef(JSON.stringify(caption ?? null));

  const own = useMemo<Registry>(
    () => ({
      register: (key, editor) => {
        editorRef.current = editor;
        registry.register(key, editor);
      },
      change: () => {
        const editor = editorRef.current;
        if (!editor) return;
        const next = captionFromTiptap(editor.getJSON());
        known.current = JSON.stringify(next ?? null);
        latest.current(next);
      },
    }),
    [registry]
  );

  const incoming = JSON.stringify(caption ?? null);
  useEffect(() => {
    if (incoming === known.current) return;
    known.current = incoming;
    editorRef.current?.commands.setContent(captionToTiptap(JSON.parse(incoming) ?? undefined), { emitUpdate: false });
  }, [incoming]);

  const field = (
    <div className={cn(EDITABLE, "min-w-0 flex-1 text-sm", bare && "-mx-1 text-muted-foreground")}>
      <TextEditor id={id} kind={kind} variant="line" content={content} placeholder={placeholder} label={label} registry={own} className={cn("text-sm", bare && "px-1 [&_p]:leading-6")} />
    </div>
  );
  if (bare) return <div contentEditable={false}>{field}</div>;
  return (
    <div contentEditable={false} className="grid gap-1 sm:flex sm:items-start sm:gap-3">
      <span className="text-xs font-semibold text-ink sm:mt-2 sm:w-28 sm:shrink-0">{label}</span>
      {field}
    </div>
  );
}

function AltField({ image, onChange }: { image: ImageRef; onChange: (alt: string) => void }) {
  const id = useId();
  const [text, setText] = useState(image.alt ?? "");
  const known = useRef(image.alt ?? "");
  // Follows the caption while it is the caption's (lib/doc/picture-edits.ts `withCaption`).
  useEffect(() => {
    if ((image.alt ?? "") === known.current) return;
    known.current = image.alt ?? "";
    setText(image.alt ?? "");
  }, [image.alt]);
  return (
    <div className="mt-1 grid gap-1">
      <label htmlFor={id} className="sr-only">
        Beskrivelse for skjermlesere
      </label>
      <input
        id={id}
        value={text}
        maxLength={300}
        onChange={(event) => {
          setText(event.target.value);
          known.current = event.target.value.replace(/\s+/g, " ").trim();
          onChange(known.current);
        }}
        placeholder="Hva bildet viser, for dem som ikke ser det"
        className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-sm text-foreground focus:border-ring focus:outline-none"
      />
    </div>
  );
}

const PLACEMENT_ICON = { left: ArrowLeft, full: MoveHorizontal, right: ArrowRight } as const;
/** Left, across, right: the order they stand in on the page. */
const PLACEMENT_ORDER = (["left", "full", "right"] as const).map((key) => PLACEMENTS.find((option) => option.key === key)!);

const overlayButton = "grid size-7 place-items-center rounded-md text-ink hover:bg-muted";

/**
 * One picture in the text, as the page shows it: floated to its side with
 * the text around it, or across the text (the node's placement, app/globals.css),
 * its caption under it. Its tools sit on the picture: drag, placement, another
 * picture, remove.
 */
export function ImageCard(props: ReactNodeViewProps & { block: ImageBlock }) {
  const { block, editor, selected, deleteNode } = props;
  const update = useBlockUpdate(props);
  const pictures = usePictures();
  const [describing, setDescribing] = useState(false);
  const editable = editor.isEditable;
  const placement = placementOf(block);
  const { image } = block;
  const source = imageSource(image);
  const framed = placement !== "full";
  const portrait = (image.height ?? 0) > (image.width ?? 0);
  const setImage = (change: (image: ImageRef) => ImageRef) => update((current) => (current.type === "image" ? { ...current, image: change(current.image) } : current));

  return (
    <NodeViewWrapper as="figure" className={cn("not-prose my-6 sm:my-0", placement === "full" && "sm:my-6", !framed && portrait && "mx-auto max-w-sm")}>
      <div contentEditable={false} className={cn("relative overflow-hidden rounded-xl bg-muted", selected && editor.isFocused && "ring-2 ring-accent ring-offset-2")}>
        {source && image.width && image.height ? (
          <MediaImage
            src={source.src}
            unoptimized={source.unoptimized}
            alt={image.alt ?? ""}
            width={image.width}
            height={image.height}
            sizes={framed ? "(min-width: 640px) 320px, 100vw" : "(min-width: 768px) 720px, 100vw"}
            className="pointer-events-none h-auto w-full select-none"
            draggable={false}
          />
        ) : (
          <div className="aspect-[4/3]" />
        )}
        {editable ? (
          <div role="toolbar" aria-label="Bilde" className="absolute left-2 top-2 flex items-center gap-0.5 rounded-lg border border-border bg-card/95 p-0.5 shadow-sm backdrop-blur">
            <span data-drag-handle draggable className={cn(overlayButton, "cursor-grab active:cursor-grabbing")} title="Dra for å flytte" aria-label="Dra for å flytte">
              <GripVertical className="size-4" aria-hidden />
            </span>
            <span className="mx-0.5 h-5 w-px bg-border" aria-hidden />
            <span role="radiogroup" aria-label="Plassering" className="flex gap-0.5">
              {PLACEMENT_ORDER.map((option) => {
                const Icon = PLACEMENT_ICON[option.key];
                const checked = placement === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    aria-label={option.label}
                    title={option.label}
                    onClick={() => update((current) => (current.type === "image" ? { ...current, float: option.float, framed: option.framed } : current))}
                    className={cn(overlayButton, checked && "bg-primary text-primary-foreground hover:bg-primary")}
                  >
                    <Icon className="size-4" aria-hidden />
                  </button>
                );
              })}
            </span>
            <span className="mx-0.5 h-5 w-px bg-border" aria-hidden />
            {pictures ? (
              <button type="button" onClick={() => pictures.open({ kind: "replace", replace: (next) => setImage((old) => replacedImage(old, next)) })} className={overlayButton} aria-label="Bytt bilde" title="Bytt bilde">
                <Replace className="size-4" aria-hidden />
              </button>
            ) : null}
            <button type="button" onClick={deleteNode} className={cn(overlayButton, "text-danger-ink hover:bg-danger-soft")} aria-label="Fjern bildet" title="Fjern bildet">
              <Trash2 className="size-4" aria-hidden />
            </button>
          </div>
        ) : null}
      </div>
      {editable ? (
        <div className="mt-2 grid gap-1">
          <CaptionField caption={image.caption} label="Bildetekst" placeholder="Bildetekst: hva viser bildet?" onChange={(caption) => setImage((current) => withCaption(current, caption))} bare />
          {image.credit ? <p contentEditable={false} className="text-xs text-muted-foreground">Foto: {image.credit}</p> : null}
          <div contentEditable={false}>
            <button type="button" aria-expanded={describing} onClick={() => setDescribing((value) => !value)} className="text-xs font-semibold text-link hover:underline">
              {describing ? "Skjul beskrivelsen" : "Beskrivelse for skjermlesere"}
            </button>
            {describing ? <AltField image={image} onChange={(alt) => setImage((current) => withAlt(current, alt))} /> : null}
          </div>
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}

/** Keys for a gallery's pictures that stay with each picture when the order changes. */
function pictureKeys(images: ImageRef[]) {
  const seen = new Map<string, number>();
  return images.map((image) => {
    const base = image.src ?? `upload-${image.upload}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return `${base}#${count}`;
  });
}

function Thumb({ image }: { image: ImageRef }) {
  const source = imageSource(image, "liten");
  return (
    <span className="relative block size-16 shrink-0 overflow-hidden rounded-md bg-muted">
      {source ? <MediaImage src={source.src} unoptimized={source.unoptimized} alt="" fill sizes="(min-width: 640px) 240px, 50vw" className="object-cover" /> : null}
    </span>
  );
}

const smallButton = "grid size-8 place-items-center rounded-md hover:bg-muted disabled:opacity-30 disabled:hover:bg-transparent";

/** A gallery in the text: shown as the page shows it, or as a list to arrange. */
export function GalleryCard(props: ReactNodeViewProps & { block: GalleryBlock }) {
  const { block, editor, selected, deleteNode } = props;
  const update = useBlockUpdate(props);
  const pictures = usePictures();
  const [arranging, setArranging] = useState(false);
  const editable = editor.isEditable;
  const count = block.images.length;
  const keys = pictureKeys(block.images);
  const setImages = (change: (images: ImageRef[]) => ImageRef[] | null, history = true) =>
    update((current) => {
      if (current.type !== "gallery") return current;
      const images = change(current.images);
      return images && images.length > 0 ? { ...current, images } : null;
    }, history);
  const move = (index: number, by: number) =>
    setImages((images) => {
      const next = [...images];
      const [picture] = next.splice(index, 1);
      next.splice(index + by, 0, picture);
      return next;
    });

  return (
    <BlockFrame
      label={`Bildegalleri · ${count} ${count === 1 ? "bilde" : "bilder"}`}
      selected={selected}
      editor={editor}
      onRemove={deleteNode}
      actions={
        <>
          {pictures ? (
            <button type="button" onClick={() => pictures.open({ kind: "gallery", append: (images) => setImages((current) => [...current, ...images]) })} className={headerButton}>
              <ImagePlus className="size-3.5" aria-hidden />
              Legg til bilder
            </button>
          ) : null}
          <button type="button" aria-pressed={arranging} onClick={() => setArranging((value) => !value)} className={headerButton}>
            <ListOrdered className="size-3.5" aria-hidden />
            {arranging ? "Ferdig" : "Ordne bildene"}
          </button>
        </>
      }
    >
      {arranging && editable ? (
        <ol contentEditable={false} className="divide-y divide-border">
          {block.images.map((image, index) => (
            <li key={keys[index]} className="flex items-start gap-3 px-3 py-2">
              <Thumb image={image} />
              <div className="grid min-w-0 flex-1 gap-1">
                <p className="truncate text-xs text-muted-foreground">{image.src ? fileOf(image.src) : image.credit ? `Foto: ${image.credit}` : "Nytt bilde"}</p>
                <CaptionField
                  caption={image.caption}
                  label="Bildetekst"
                  placeholder="Hva viser bildet?"
                  onChange={(caption) => setImages((images) => images.map((item, at) => (at === index ? withCaption(item, caption) : item)))}
                />
              </div>
              <div className="flex shrink-0 flex-col gap-0.5 sm:flex-row">
                <button type="button" onClick={() => move(index, -1)} disabled={index === 0} className={smallButton} aria-label="Flytt opp" title="Flytt opp">
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button type="button" onClick={() => move(index, 1)} disabled={index === count - 1} className={smallButton} aria-label="Flytt ned" title="Flytt ned">
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setImages((images) => images.filter((_, at) => at !== index))}
                  className={cn(smallButton, "text-danger-ink hover:bg-danger-soft")}
                  aria-label={count === 1 ? "Fjern bildet og galleriet" : "Fjern bildet fra galleriet"}
                  title={count === 1 ? "Fjern bildet og galleriet" : "Fjern bildet fra galleriet"}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div contentEditable={false} className="pointer-events-none select-none p-3">
          <WikiContent blocks={[{ ...block, caption: undefined }]} className="prose-sm" />
        </div>
      )}
      {editable ? (
        <div className="border-t border-border px-3 py-2">
          <CaptionField
            caption={block.caption}
            label="Tekst under galleriet"
            placeholder="Valgfritt"
            onChange={(caption) =>
              update((current) => {
                if (current.type !== "gallery") return current;
                const next = { ...current };
                if (caption) next.caption = caption;
                else delete next.caption;
                return next;
              })
            }
          />
        </div>
      ) : null}
    </BlockFrame>
  );
}
