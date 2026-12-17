"use client";

import type { Editor } from "@tiptap/core";
import {
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Bold,
  Film,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  SeparatorHorizontal,
  Sigma,
  Subscript,
  Superscript,
  Table,
  Undo2,
  IndentIncrease,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useId, useState, useSyncExternalStore } from "react";
import type { PageKind } from "@/lib/content/types";
import type { LinkKind } from "@/lib/doc/model";
import { videoFromUrl } from "@/lib/doc/edit-state";
import { cn } from "@/lib/utils";
import { noteFromText } from "@/components/edit/node-views";
import { FormulaField, useFormula } from "@/components/edit/formula-field";
import type { Inline } from "@/lib/doc/model";

export type PageTitle = { slug: string; title: string };

type Panel = "link" | "note" | "video" | "formula" | null;

/** Keeps the text box's selection when a toolbar button is pressed. */
const keepSelection = (event: React.MouseEvent) => event.preventDefault();

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onMouseDown={keepSelection}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={label}
      aria-label={label}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-md text-ink transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-35",
        active && "bg-ink text-white hover:bg-ink/90"
      )}
    >
      {children}
    </button>
  );
}

/**
 * What the buttons show for the text being written in, read again on each of its
 * transactions. Not Tiptap's `useEditorState`: when focus moves to another text,
 * it kept the last text's state until the new one's next transaction, and the
 * click that moved focus has made its transaction by then (the table tools
 * stayed hidden after a first click in a cell). Its `editor.state` is a new
 * object on each transaction and is read anew when the editor changes.
 */
function useToolState(editor: Editor | null) {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!editor) return () => {};
      editor.on("transaction", notify);
      return () => {
        editor.off("transaction", notify);
      };
    },
    [editor]
  );
  const current = useSyncExternalStore(
    subscribe,
    () => (editor && !editor.isDestroyed ? editor.state : null),
    () => null
  );
  if (!editor || !current) return null;
  return {
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    sup: editor.isActive("superscript"),
    sub: editor.isActive("subscript"),
    indent: Boolean(editor.getAttributes("paragraph").indent),
    link: editor.isActive("link"),
    bullet: editor.isActive("bulletList"),
    ordered: editor.isActive("orderedList"),
    h2: editor.isActive("heading", { level: 2 }),
    h3: editor.isActive("heading", { level: 3 }),
    table: editor.isActive("table"),
    headerRow: firstRowIsHeader(editor),
    undo: editor.can().undo(),
    redo: editor.can().redo(),
  };
}

/** A new formula: its LaTeX and how it will look, put in where the cursor stood. */
function FormulaPanel({ onInsert, onCancel }: { onInsert: (node: Extract<Inline, { t: "math" }>) => void; onCancel: () => void }) {
  const formula = useFormula();
  const insert = () => formula.node && onInsert(formula.node);
  return (
    <div className="border-t border-border px-3 py-3">
      <FormulaField formula={formula} autoFocus onSubmit={insert} />
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={insert} disabled={!formula.node} className="h-9 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          Sett inn
        </button>
        <button type="button" onClick={onCancel} className="h-9 rounded-md px-2 text-sm font-semibold hover:bg-muted">
          Avbryt
        </button>
      </div>
    </div>
  );
}

/** A tool named by its words, for what an icon would not say (table rows and columns). */
function TextButton({ label, active, danger, onClick }: { label: string; active?: boolean; danger?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onMouseDown={keepSelection}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "h-9 shrink-0 whitespace-nowrap rounded-md px-2 text-xs font-semibold transition-colors",
        danger ? "text-danger-ink hover:bg-danger-soft" : "text-ink hover:bg-muted",
        active && "bg-ink text-white hover:bg-ink/90"
      )}
    >
      {label}
    </button>
  );
}

/** Whether the table the cursor is in has a header row (every cell of its first row a header). */
function firstRowIsHeader(editor: Editor): boolean {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name !== "table") continue;
    const first = node.firstChild;
    if (!first || first.childCount === 0) return false;
    let header = true;
    first.forEach((cell) => {
      if (cell.type.name !== "tableHeader") header = false;
    });
    return header;
  }
  return false;
}

const lookupKey = (value: string) => value.replaceAll("_", " ").replace(/\s+/g, " ").trim().toLocaleLowerCase("nb-NO");

/** What a typed link target means: a page on the site, a web address, or nothing yet. */
function readTarget(text: string, titles: Map<string, PageTitle>): { kind: LinkKind; href: string; hint: string } | null {
  const value = text.trim();
  if (!value) return null;
  const page = titles.get(lookupKey(value));
  if (page) return { kind: "page", href: page.slug, hint: `Lenker til siden «${page.title}».` };
  if (/^(https?:\/\/|mailto:|tel:)/i.test(value)) return { kind: "external", href: value, hint: "Lenker ut av Dykkepedia." };
  if (/^www\.|^[^\s/]+\.(no|com|org|net|se|dk|de|uk|info|eu)(\/|$)/i.test(value)) return { kind: "external", href: `https://${value}`, hint: `Lenker til https://${value}` };
  return { kind: "page", href: value, hint: `Ingen side heter «${value}». Lenken blir vanlig tekst når du lagrer.` };
}

/** `onPicture`: where the text can have pictures, opens the picture panel for the text being written in. */
export function Toolbar({ editor, kind, line, titles, onPicture, className }: { editor: Editor | null; kind: PageKind; line: boolean; titles: PageTitle[]; onPicture?: () => void; className?: string }) {
  const ids = { input: useId(), list: useId() };
  const [panel, setPanel] = useState<Panel>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [titleMap] = useState(() => new Map(titles.map((page) => [lookupKey(page.title), page])));

  const state = useToolState(editor);

  // A different text box got focus: close what was open for the last one.
  useEffect(() => {
    setPanel(null);
  }, [editor]);

  const open = (next: Panel) => {
    if (!editor) return;
    setError(null);
    if (next === "link") {
      const attrs = editor.getAttributes("link") as { kind?: LinkKind; href?: string };
      const page = attrs.kind === "page" ? titles.find((item) => item.slug === attrs.href) : undefined;
      setValue(page?.title ?? attrs.href ?? "");
    } else setValue("");
    setPanel(panel === next ? null : next);
  };

  const apply = () => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (panel === "link") {
      const target = readTarget(value, titleMap);
      if (!target) {
        chain.extendMarkRange("link").unsetLink().run();
      } else if (editor.state.selection.empty && !editor.isActive("link")) {
        const text = target.kind === "page" ? (titles.find((item) => item.slug === target.href)?.title ?? value.trim()) : value.trim();
        chain.insertContent({ type: "text", text, marks: [{ type: "link", attrs: { kind: target.kind, href: target.href } }] }).insertContent(" ").run();
      } else {
        chain.extendMarkRange("link").setMark("link", { kind: target.kind, href: target.href }).run();
      }
    } else if (panel === "note") {
      if (!value.trim()) return setError("Skriv hvor opplysningen kommer fra.");
      chain.insertContent({ type: "footnote", attrs: { content: noteFromText(value) } }).run();
    } else if (panel === "video") {
      const video = videoFromUrl(value);
      if (!video) return setError("Lim inn en adresse fra YouTube, Vimeo eller Sketchfab.");
      chain.insertContent({ type: "locked", attrs: { block: video } }).run();
    }
    setPanel(null);
  };

  const target = panel === "link" ? readTarget(value, titleMap) : null;
  const run = (command: (editor: Editor) => void) => () => editor && command(editor);
  const off = !editor;
  // A table's cells hold text only: no blocks go in them.
  const noBlocks = off || line || Boolean(state?.table);
  const inList = Boolean(state?.bullet || state?.ordered);

  return (
    <div data-formatting className={className}>
      <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto py-1 sm:flex-wrap" role="toolbar" aria-label="Formatering">
        <ToolButton label="Fet (⌘B)" active={state?.bold} disabled={off} onClick={run((e) => e.chain().focus().toggleBold().run())}>
          <Bold className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Kursiv (⌘I)" active={state?.italic} disabled={off} onClick={run((e) => e.chain().focus().toggleItalic().run())}>
          <Italic className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Hevet skrift (⌘.)" active={state?.sup} disabled={off} onClick={run((e) => e.chain().focus().toggleSuperscript().run())}>
          <Superscript className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Senket skrift (⌘,)" active={state?.sub} disabled={off} onClick={run((e) => e.chain().focus().toggleSubscript().run())}>
          <Subscript className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Lenke" active={state?.link || panel === "link"} disabled={off} onClick={() => open("link")}>
          <Link2 className="size-4" aria-hidden />
        </ToolButton>
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        {kind === "article" ? (
          <ToolButton label="Overskrift" active={state?.h2} disabled={off || line} onClick={run((e) => e.chain().focus().toggleHeading({ level: 2 }).run())}>
            <Heading2 className="size-4" aria-hidden />
          </ToolButton>
        ) : null}
        <ToolButton label="Underoverskrift" active={state?.h3} disabled={off || line} onClick={run((e) => e.chain().focus().toggleHeading({ level: 3 }).run())}>
          <Heading3 className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Punktliste" active={state?.bullet} disabled={off || line} onClick={run((e) => e.chain().focus().toggleBulletList().run())}>
          <List className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Nummerert liste" active={state?.ordered} disabled={off || line} onClick={run((e) => e.chain().focus().toggleOrderedList().run())}>
          <ListOrdered className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton
          label="Innrykk"
          active={state?.indent}
          disabled={noBlocks || inList || state?.h2 || state?.h3}
          onClick={run((e) => e.chain().focus().updateAttributes("paragraph", { indent: e.getAttributes("paragraph").indent ? null : 1 }).run())}
        >
          <IndentIncrease className="size-4" aria-hidden />
        </ToolButton>
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        <ToolButton label="Kilde (fotnote)" active={panel === "note"} disabled={off} onClick={() => open("note")}>
          <Quote className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Formel" active={panel === "formula"} disabled={off} onClick={() => open("formula")}>
          <Sigma className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Video eller 3D-modell (YouTube, Vimeo, Sketchfab)" active={panel === "video"} disabled={noBlocks} onClick={() => open("video")}>
          <Film className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Tabell" disabled={noBlocks} onClick={run((e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}>
          <Table className="size-4" aria-hidden />
        </ToolButton>
        {onPicture ? (
          <ToolButton label="Bilde" disabled={noBlocks} onClick={onPicture}>
            <ImagePlus className="size-4" aria-hidden />
          </ToolButton>
        ) : null}
        <ToolButton label="Skillelinje" disabled={noBlocks} onClick={run((e) => e.chain().focus().setHorizontalRule().run())}>
          <SeparatorHorizontal className="size-4" aria-hidden />
        </ToolButton>
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        <ToolButton label="Angre (⌘Z)" disabled={!state?.undo} onClick={run((e) => e.chain().focus().undo().run())}>
          <Undo2 className="size-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Gjør om (⇧⌘Z)" disabled={!state?.redo} onClick={run((e) => e.chain().focus().redo().run())}>
          <Redo2 className="size-4" aria-hidden />
        </ToolButton>
      </div>

      {state?.table && !line ? (
        <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto border-t border-border py-1 sm:flex-wrap" role="toolbar" aria-label="Tabell">
          <span className="mr-1 shrink-0 px-1 text-xs font-semibold text-muted-foreground">Tabell</span>
          <ToolButton label="Ny rad over" onClick={run((e) => e.chain().focus().addRowBefore().run())}>
            <BetweenHorizontalStart className="size-4" aria-hidden />
          </ToolButton>
          <ToolButton label="Ny rad under" onClick={run((e) => e.chain().focus().addRowAfter().run())}>
            <BetweenHorizontalEnd className="size-4" aria-hidden />
          </ToolButton>
          <ToolButton label="Ny kolonne til venstre" onClick={run((e) => e.chain().focus().addColumnBefore().run())}>
            <BetweenVerticalStart className="size-4" aria-hidden />
          </ToolButton>
          <ToolButton label="Ny kolonne til høyre" onClick={run((e) => e.chain().focus().addColumnAfter().run())}>
            <BetweenVerticalEnd className="size-4" aria-hidden />
          </ToolButton>
          <span className="mx-1 h-6 w-px shrink-0 bg-border" aria-hidden />
          <TextButton label="Overskriftsrad" active={state.headerRow} onClick={run((e) => e.chain().focus().toggleHeaderRow().run())} />
          <span className="mx-1 h-6 w-px shrink-0 bg-border" aria-hidden />
          <TextButton label="Fjern raden" danger onClick={run((e) => e.chain().focus().deleteRow().run())} />
          <TextButton label="Fjern kolonnen" danger onClick={run((e) => e.chain().focus().deleteColumn().run())} />
          <TextButton label="Fjern tabellen" danger onClick={run((e) => e.chain().focus().deleteTable().run())} />
        </div>
      ) : null}

      {panel === "formula" && editor ? (
        <FormulaPanel
          onInsert={(node) => {
            editor.chain().focus().insertContent({ type: "math", attrs: { node } }).run();
            setPanel(null);
          }}
          onCancel={() => setPanel(null)}
        />
      ) : null}

      {panel && panel !== "formula" ? (
        <form
          className="border-t border-border px-3 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          <label htmlFor={ids.input} className="block text-xs font-semibold text-ink">
            {panel === "link" ? "Side eller nettadresse" : panel === "note" ? "Kilde" : "Lenke til video eller 3D-modell"}
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <input
              id={ids.input}
              autoFocus
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
              list={panel === "link" ? ids.list : undefined}
              placeholder={panel === "link" ? "Gulen, eller https://…" : panel === "note" ? "Skipsforlis i Bergensleden, s. 122" : "https://youtu.be/… eller https://sketchfab.com/3d-models/…"}
              className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-sm focus:border-ring focus:outline-none"
            />
            {panel === "link" ? (
              <datalist id={ids.list}>
                {value.trim().length >= 2
                  ? titles
                      .filter((page) => lookupKey(page.title).includes(lookupKey(value)))
                      .slice(0, 12)
                      .map((page) => <option key={page.slug} value={page.title} />)
                  : null}
              </datalist>
            ) : null}
            <button type="submit" className="h-9 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground">
              {panel === "link" && !value.trim() ? "Fjern lenken" : panel === "link" ? "Lenk" : "Sett inn"}
            </button>
            <button type="button" onClick={() => setPanel(null)} className="h-9 rounded-md px-2 text-sm font-semibold hover:bg-muted">
              Avbryt
            </button>
          </div>
          {error ? (
            <p role="alert" className="mt-1 text-xs text-danger-ink">
              {error}
            </p>
          ) : target ? (
            <p className={cn("mt-1 text-xs", target.hint.startsWith("Ingen") ? "text-warn-ink" : "text-muted-foreground")}>{target.hint}</p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
