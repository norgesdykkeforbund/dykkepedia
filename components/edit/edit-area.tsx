"use client";

import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Pencil } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { SectionAnchors } from "@/lib/doc/page-doc";
import type { EntrySummary } from "@/lib/content/types";
import { cn } from "@/lib/utils";
import { useEdit } from "./edit-context";
import { EntryFields, FactTablesEditor, PositionFields } from "./entry-editor";
import { HeroEditor, SectionsEditor } from "./page-parts";

const labels = {
  facts: "Fakta og kjennetegn",
  position: "Posisjon og kontakt",
  tables: "Flere fakta",
  image: "Hovedbilde",
  text: "Tekst",
  lead: "Innledning",
  talk: "Diskusjon",
};

export type Area = keyof typeof labels;
export type RenderArea = (area: Area, content?: ReactNode, className?: string) => ReactNode;

// The contents menu describes the saved version. Follow its heading nodes
// through edits without writing DOM IDs into the document or clipboard.
function headingAnchors(ids: string[]) {
  return new Plugin<DecorationSet>({
    state: {
      init(_, state) {
        const marks: Decoration[] = [];
        state.doc.forEach((node, pos) => {
          if (node.type.name !== "heading") return;
          const id = ids[marks.length];
          if (id) marks.push(Decoration.node(pos, pos + node.nodeSize, { id }));
        });
        return DecorationSet.create(state.doc, marks);
      },
      apply: (tr, marks) => marks.map(tr.mapping, tr.doc),
    },
    props: { decorations(state) { return this.getState(state); } },
  });
}

// Keep the reader's server-rendered content until the field is activated.
// Editors stay mounted after opening so subsequent edits retain undo history.
export function EditArea({ area, children, summary, className, anchors }: {
  area: Area;
  children?: ReactNode;
  summary?: EntrySummary | null;
  className?: string;
  anchors?: Record<string, SectionAnchors>;
}) {
  const { kind, editorFor } = useEdit();
  const [active, setActive] = useState(!children && (area === "text" || area === "talk"));
  const region = useRef<HTMLDivElement>(null);
  const text = area === "text" || area === "lead" || area === "talk";

  function activate(event: React.MouseEvent) {
    if (!text) {
      setActive(true);
      return;
    }
    // The editor is already mounted. Put the caret under the initiating
    // pointer, including on touch devices that require synchronous focus.
    flushSync(() => setActive(true));
    const fields = region.current?.querySelectorAll<HTMLElement>(".ProseMirror");
    if (!fields?.length) return;
    if (anchors) {
      for (const [key, section] of Object.entries(anchors)) {
        if (section.headings.length) editorFor("section:" + key)?.registerPlugin(headingAnchors(section.headings));
      }
    }
    const field = Array.from(fields).find((el) => event.detail && el.getBoundingClientRect().bottom >= event.clientY) ?? fields[0];
    const editor = editorFor(field.dataset.editField ?? "");
    if (!editor) return;
    const point = event.detail ? editor.view.posAtCoords({ left: event.clientX, top: event.clientY }) : null;
    editor.commands.focus(point?.pos ?? "start", { scrollIntoView: false });
  }

  const label = labels[area];
  return (
    <div ref={region} data-edit-area={area} data-open={active || undefined} className={cn("relative scroll-mt-[calc(var(--sticky-top)+1rem)]", className)}>
      {!active && (
        <>
          <div inert className={cn("pointer-events-none", area === "facts" && "space-y-8", area === "position" && "space-y-6")}>
            {children}
          </div>
          <button
            type="button"
            onClick={activate}
            aria-label={`Rediger ${label.toLowerCase()}`}
            className={cn(
              "group cursor-pointer rounded-lg border border-dashed border-ink/30 hover:border-ring focus-visible:border-ring",
              children ? "absolute -inset-1.5 z-10" : "px-3 py-2 text-sm font-semibold text-ink"
            )}
          >
            {!children && label}
            {children && (
              <span className="absolute -top-2 right-0 grid size-7 place-items-center rounded-full border border-border bg-card text-ink shadow-sm group-hover:bg-muted">
                <Pencil className="size-3.5" aria-hidden />
              </span>
            )}
          </button>
        </>
      )}
      {text && (
        <div hidden={!active}>
          <SectionsEditor anchors={active ? anchors : undefined} talk={area === "talk"} lead={area === "lead"} />
        </div>
      )}
      {active && area === "image" && <HeroEditor />}
      {active && kind !== "article" && area === "facts" && (
        <div className="space-y-8">
          <EntryFields kind={kind} summary={summary ?? null} />
        </div>
      )}
      {active && kind !== "article" && area === "position" && (
        <div className="space-y-6">
          <PositionFields kind={kind} />
        </div>
      )}
      {active && kind !== "article" && area === "tables" && <FactTablesEditor kind={kind} />}
    </div>
  );
}
