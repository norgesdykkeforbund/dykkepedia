"use client";

/**
 * What every field on the page being edited needs: the draft of the plain
 * facts, the editors' starting content and registry, and where to report a
 * number that is not one. Provided by components/edit/page-editor.tsx.
 *
 * Text fields are addressed by the keys of lib/doc/edit-state.ts
 * (`section:<key>`, `imageCaption`, `parking`, `notes`, `fact:<id>`), one
 * Tiptap editor per key, so a shared editing session can later bind each to
 * its own part of a shared document (docs/collaboration-plan.md, Phase 3).
 */
import type { Editor, JSONContent } from "@tiptap/core";
import { type ReactNode, createContext, useContext, useId, useState } from "react";
import type { ImageInfo, PageKind } from "@/lib/content/types";
import { type Draft, parseNumber } from "@/lib/doc/edit-state";
import { cn } from "@/lib/utils";
import type { PageTitle } from "@/components/edit/toolbar";
import { type Registry, TextEditor } from "@/components/edit/text-editor";

export type EditContextValue = {
  editorFor: (id: string) => Editor | undefined;
  kind: PageKind;
  bodyKind: PageKind;
  /** Null for a page not yet created. */
  slug: string | null;
  /** Every page, for the link tool's completions. */
  titles: PageTitle[];
  draft: Draft;
  update: (change: Partial<Draft>) => void;
  initial: Map<string, JSONContent>;
  registry: Registry;
  /** Report whether what is typed in a number field is a number. */
  onValidity: (field: string, valid: boolean) => void;
  /** The page's picture as stored, when it has one. */
  baseImage: ImageInfo | null;
  /** The text boxes that are empty now (`section:<key>`). */
  empty: ReadonlySet<string>;
  /** The position the page was opened with, to tell when it moved. */
  basePosition: { lat: number | null; lon: number | null };
};

const EditContext = createContext<EditContextValue | null>(null);

export function EditProvider({ value, children }: { value: EditContextValue; children: ReactNode }) {
  return <EditContext.Provider value={value}>{children}</EditContext.Provider>;
}

export function useEdit(): EditContextValue {
  const value = useContext(EditContext);
  if (!value) throw new Error("useEdit outside EditProvider");
  return value;
}

/**
 * How an editable part of the page is marked: a dashed frame that turns
 * solid while it is being edited. The frame sits outside the text, so the
 * text stays where it is on the page.
 */
export const EDITABLE =
  "rounded-lg border border-dashed border-ink/25 bg-card/50 transition-colors hover:border-ink/45 hover:bg-card focus-within:border-solid focus-within:border-ring focus-within:bg-card";

export const inputClass =
  "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none aria-[invalid=true]:border-danger";

/** A one-line formatted field (Parkering, Merknader, a caption, a fact's value), always mounted so its undo history and text stay. */
export function LineField({ id, label, hint, className, editorClassName }: { id: string; label: string; hint: string; className?: string; editorClassName?: string }) {
  const { kind, initial, registry } = useEdit();
  return (
    <div className={cn(EDITABLE, "-mx-2", className)}>
      <TextEditor id={id} kind={kind} variant="line" content={initial.get(id)} placeholder={hint} label={label} registry={registry} className={editorClassName} />
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  maxLength,
  className,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  type?: string;
  maxLength?: number;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <input id={id} type={type} maxLength={maxLength} value={value ?? ""} placeholder={placeholder} onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)} className={cn(inputClass, "mt-1")} />
    </div>
  );
}

/** A number box that accepts "12,5" and says so when what is typed is not a number. */
export function NumberField({
  label,
  value,
  onChange,
  onValidity,
  unit,
  className,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  onValidity: (valid: boolean) => void;
  unit?: string;
  className?: string;
}) {
  const id = useId();
  const [text, setText] = useState(value === null ? "" : String(value));
  const [shown, setShown] = useState(value);
  // A value set from elsewhere (the map) replaces what is typed.
  if (value !== shown) {
    setShown(value);
    if (parseNumber(text) !== value) setText(value === null ? "" : String(value));
  }
  const invalid = Number.isNaN(parseNumber(text));
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          inputMode="decimal"
          value={text}
          aria-invalid={invalid}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            const parsed = parseNumber(next);
            onValidity(!Number.isNaN(parsed));
            if (!Number.isNaN(parsed)) {
              setShown(parsed);
              onChange(parsed);
            }
          }}
          className={cn(inputClass, unit && "pr-9", "tabular")}
        />
        {unit ? <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{unit}</span> : null}
      </div>
      {invalid ? <p className="mt-1 text-xs text-danger-ink">Skriv et tall.</p> : null}
    </div>
  );
}

export function Check({ label, checked, onChange, className }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; className?: string }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2 text-sm", className)}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 accent-[oklch(var(--ink))]" />
      {label}
    </label>
  );
}
