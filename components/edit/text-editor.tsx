"use client";

import type { Editor, Extensions, JSONContent } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import type { PageKind } from "@/lib/content/types";
import { placementOf } from "@/lib/doc/picture-edits";
import { Footnote, Locked, type LockedBlock, MathInline, bodyExtensions, inlineExtensions } from "@/lib/doc/tiptap";
import { cn } from "@/lib/utils";
import { FootnoteView, LockedView, MathView } from "@/components/edit/node-views";
import { EDITABLE, useEdit } from "@/components/edit/edit-context";
import { usePictures } from "@/components/edit/picture-panel";
import { Toolbar } from "@/components/edit/toolbar";

const FootnoteNode = Footnote.extend({ addNodeView: () => ReactNodeViewRenderer(FootnoteView) });
const MathNode = MathInline.extend({ addNodeView: () => ReactNodeViewRenderer(MathView) });
// A picture's placement on the node's outer element, so the picture floats in the text as on the page (app/globals.css).
const LockedNode = Locked.extend({
  addNodeView: () =>
    ReactNodeViewRenderer(LockedView, {
      attrs: ({ node }) => {
        const block = node.attrs.block as LockedBlock | null;
        return { "data-place": block?.type === "image" ? placementOf(block) : "block" };
      },
    }),
});

/** The shared schema (lib/doc/tiptap.ts) with how its special nodes look in the browser. */
function withViews(list: Extensions): Extensions {
  return list.map((extension) => (extension.name === "footnote" ? FootnoteNode : extension.name === "math" ? MathNode : extension.name === "locked" ? LockedNode : extension));
}

export type Registry = {
  /** An editor was created (or destroyed, with null). */
  register: (id: string, editor: Editor | null) => void;
  /** Something changed in an editor. */
  change: (id: string) => void;
};

/**
 * One rich-text box, styled as the text it edits so the page keeps its
 * look: a section of the page ("section"), or one formatted fact such as
 * Parkering ("line": one paragraph, no lists or headings). While the box
 * has focus, the formatting toolbar docks at its top inside the frame: a
 * section draws its own frame only then, and its per-block frames step
 * back (app/globals.css); a line's frame is drawn by the caller. Focus
 * inside a text box nested in this one (a picture's caption) does not
 * count — that box shows its own toolbar.
 */
export function TextEditor({
  id,
  kind,
  variant,
  content,
  placeholder,
  label,
  registry,
  className,
}: {
  id: string;
  kind: PageKind;
  variant: "section" | "line";
  content: JSONContent | undefined;
  placeholder: string;
  label: string;
  registry: Registry;
  className?: string;
}) {
  const { titles } = useEdit();
  const pictures = usePictures();
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

  // The registry's functions are stable; read them through a ref so the editor is made once.
  const callbacks = useRef(registry);
  useEffect(() => {
    callbacks.current = registry;
  });

  const editor = useEditor({
    extensions: [...withViews(variant === "section" ? bodyExtensions(kind) : inlineExtensions()), Placeholder.configure({ placeholder })],
    content,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      // Leave room for the site header and the fixed save controls when typing.
      scrollMargin: { top: 120, right: 0, bottom: 96, left: 0 },
      scrollThreshold: { top: 110, right: 0, bottom: 80, left: 0 },
      attributes: {
        class: cn(
          "tiptap prose prose-slate max-w-none focus:outline-none prose-headings:scroll-mt-[calc(var(--sticky-top)+1rem)] prose-headings:text-ink prose-p:leading-7",
          variant === "section" ? "min-h-[3.25rem]" : "px-2 py-1 prose-p:my-0 [&_p]:leading-6",
          className
        ),
        "data-edit-field": id,
        "aria-label": label,
        role: "textbox",
        "aria-multiline": variant === "section" ? "true" : "false",
      },
    },
    onCreate: ({ editor: created }) => callbacks.current.register(id, created),
    onDestroy: () => callbacks.current.register(id, null),
    onUpdate: () => callbacks.current.change(id),
  });

  // The nearest text box around an element: a box is active only for focus
  // in its own editor or toolbar, not in a box nested inside it.
  const inOwnBox = (target: EventTarget | null) => target instanceof Element && target.closest("[data-edit-box]") === box.current;

  return (
    <div
      ref={box}
      data-edit-box={variant}
      data-edit-active={active || undefined}
      onFocus={(event) => {
        if (inOwnBox(event.target)) setActive(true);
      }}
      onBlur={(event) => {
        if (!inOwnBox(event.relatedTarget)) setActive(false);
      }}
      className={cn(variant === "section" && active && EDITABLE)}
    >
      {active && editor ? (
        <Toolbar
          editor={editor}
          kind={kind}
          line={variant === "line"}
          titles={titles}
          onPicture={
            pictures
              ? () => {
                  if (variant === "section") pictures.open({ kind: "insert", editor });
                }
              : undefined
          }
          className="rounded-t-md border-b border-border bg-muted/40 px-1"
        />
      ) : null}
      <EditorContent editor={editor} />
    </div>
  );
}
