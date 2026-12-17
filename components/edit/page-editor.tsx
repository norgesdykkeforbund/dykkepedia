"use client";

/**
 * Editing on the page itself: the page's own layout, with the text in
 * editors where it stands and each fact editable where the page shows it
 * (components/edit/entry-editor.tsx for places; articles and discussions
 * here). A bar under the site header holds the formatting tools, Avbryt and
 * Lagre; Lagre asks what was changed and saves. No preview: what is edited
 * already looks like the page.
 *
 * The state is the same as before the page became the editor: a `Draft` of
 * the plain facts and one Tiptap editor per text field, assembled into a
 * page document on save (lib/doc/edit-state.ts), checked by the server
 * (lib/doc/validate.ts) and stored as a new version (409 when someone saved
 * in between).
 */
import { accountsEnabled } from "@/lib/accounts/enabled";
import type { Editor } from "@tiptap/core";
import { ArrowLeft, Pencil, X } from "lucide-react";
import Link from "@/components/hover-prefetch-link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ArticleSummary, EntryKind, EntrySummary } from "@/lib/content/types";
import { slugForTitle } from "@/lib/doc/new-page";
import type { TalkOf } from "@/lib/content/live";
import { type Draft, finishEditing, startEditing } from "@/lib/doc/edit-state";
import { type PageDoc, bodyKind, SECTION_OUTLINES } from "@/lib/doc/page-doc";
import { SITE_LICENCE } from "@/lib/licence";
import { cn } from "@/lib/utils";
import { wikiHref } from "@/lib/wiki-namespaces";
import { ArticleShell } from "@/components/detail/article-layout";
import { heroFit } from "@/components/detail/parts";
import { TalkHeading, talkTitle } from "@/components/detail/talk-view";
import { type EditContextValue, EditProvider } from "@/components/edit/edit-context";
import { EntryEditor } from "@/components/edit/entry-editor";
import { HeroEditor, SectionsEditor } from "@/components/edit/page-parts";
import { PicturesProvider, usePicturePanel } from "@/components/edit/picture-panel";
import type { Registry } from "@/components/edit/text-editor";
import { type PageTitle, Toolbar } from "@/components/edit/toolbar";

type Props = {
  /** The page being edited; null for a new page, which is created by the first save. */
  slug: string | null;
  doc: PageDoc;
  /** The version being edited; null when it is the imported one (or a new page). */
  parentId: number | null;
  canSave: boolean;
  /** Every page, for links. */
  titles: PageTitle[];
  /** The page's summary as the lists show it (region, drive time, article theme), for the parts of the page not edited here. */
  summary?: EntrySummary | ArticleSummary | null;
  /** For a new page: back to choosing its name and kind. */
  onBack?: () => void;
  /** Editing a discussion (`Diskusjon:<slug>`): text only, no facts. */
  talk?: TalkOf;
};

const TALK_HINT = "Nye innlegg nederst, med navn og dato.";
const LEAVE_WARNING = "Endringene dine er ikke lagret. Vil du forlate siden likevel?";

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "error"; message: string } | { kind: "stale"; message: string };

const SAVE_BLOCKERS: Record<string, string> = {
  lat: "breddegraden",
  lon: "lengdegraden",
  depthMin: "grunnest",
  depthMax: "dypest",
};

export function PageEditor({ slug, doc: docProp, parentId: parentProp, canSave, titles, summary = null, onBack, talk }: Props) {
  const router = useRouter();
  const ids = { comment: useId(), trap: useId(), panel: useId() };
  const creating = slug === null;
  const pageHref = slug === null ? null : wikiHref(slug);
  const apiUrl = slug === null ? "/api/pages" : `/api/pages/${encodeURIComponent(slug)}`;

  // The version the edit started from, kept even if the page's data is refreshed underneath: saving must name it, or a save in between would be overwritten instead of refused (409).
  const [{ doc, parentId }] = useState(() => ({ doc: docProp, parentId: parentProp }));
  const kind = doc.kind;
  const [{ draft: startDraft, initial }] = useState(() => startEditing(doc));
  const [draft, setDraft] = useState<Draft>(startDraft);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [active, setActive] = useState<{ id: string; editor: Editor } | null>(null);
  const [version, setVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [comment, setComment] = useState("");
  const [trap, setTrap] = useState("");
  const [saving, setSaving] = useState(false);
  const [empty, setEmpty] = useState<ReadonlySet<string>>(
    () => new Set(SECTION_OUTLINES[bodyKind(doc)].filter((def) => !doc.sections.find((section) => section.key === def.key)?.blocks.length).map((def) => `section:${def.key}`))
  );
  const [textFocused, setTextFocused] = useState(false);

  const editors = useRef(new Map<string, Editor>());
  // Pictures in the text: from the archive or uploaded, anywhere but a discussion. A page being
  // made uploads under the address its name gives (app/api/pages/[slug]/sidebilder/route.ts).
  const { pictures, panel: picturePanel } = usePicturePanel({ slug: slug ?? slugForTitle(docProp.title), enabled: !talk, uploads: true });

  const registry = useMemo<Registry>(
    () => ({
      register: (id, editor) => {
        if (editor) editors.current.set(id, editor);
        else editors.current.delete(id);
        setActive((current) => (current && current.id === id && !editor ? null : current));
      },
      focus: (id, editor) => setActive((current) => (current?.editor === editor ? current : { id, editor })),
      change: (id) => {
        setVersion((value) => value + 1);
        const editor = editors.current.get(id);
        if (!id.startsWith("section:") || !editor) return;
        const isEmpty = editor.isEmpty;
        setEmpty((current) => {
          if (current.has(id) === isEmpty) return current;
          const next = new Set(current);
          if (isEmpty) next.add(id);
          else next.delete(id);
          return next;
        });
      },
    }),
    []
  );

  const json = useCallback((key: string) => editors.current.get(key)?.getJSON() ?? initial.get(key), [initial]);
  const assemble = useCallback((from: Draft) => finishEditing(doc, from, json), [doc, json]);
  // What saving untouched would send; anything else is a change. A new page can always be saved.
  const baseline = useMemo(() => JSON.stringify(finishEditing(doc, startDraft, (key) => initial.get(key))), [doc, startDraft, initial]);

  // Any edit counts as a change at once (Lagre lights up while typing); the comparison, which is slower, follows when typing pauses and turns it off again if the page is back as it was.
  useEffect(() => {
    if (version > 0 || draft !== startDraft) setDirty(true);
    const timer = window.setTimeout(() => setDirty(creating || JSON.stringify(assemble(draft)) !== baseline), 200);
    return () => window.clearTimeout(timer);
  }, [assemble, baseline, creating, draft, startDraft, version]);

  // Leaving with unsaved changes asks first: closing or reloading the tab, and following a link on the page.
  useEffect(() => {
    if (!dirty || saving) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download") || link.hasAttribute("data-lightbox")) return;
      // Links inside the text being edited are not followed.
      if (link.closest("[contenteditable='true']")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin === window.location.origin && url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (!window.confirm(LEAVE_WARNING)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, saving]);

  // On a phone the formatting tools show only while a text is being written in.
  useEffect(() => {
    const check = () => {
      const element = document.activeElement;
      setTextFocused(Boolean(element?.closest(".ProseMirror, [data-edit-tools]")));
    };
    const later = () => window.setTimeout(check, 0);
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", later);
    };
  }, []);

  const update = useCallback((change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change })), []);
  const onValidity = useCallback(
    (field: string, valid: boolean) =>
      setInvalid((current) => {
        if (valid === !current.has(field)) return current;
        const next = new Set(current);
        if (valid) next.delete(field);
        else next.add(field);
        return next;
      }),
    []
  );

  const problem = (() => {
    const bad = [...invalid].map((field) => SAVE_BLOCKERS[field] ?? field);
    if (bad.length) return `Rett ${bad.join(", ")}: det må være et tall.`;
    if ((draft.lat === null) !== (draft.lon === null)) return "Fyll inn både bredde- og lengdegrad, eller ingen av dem.";
    if (draft.depth && draft.depth.min !== null && draft.depth.max !== null && draft.depth.min > draft.depth.max) return "Grunnest kan ikke være dypere enn dypest.";
    return null;
  })();

  const [authorName, setAuthorName] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const save = async () => {
    if (problem) return setStatus({ kind: "error", message: problem });
    setStatus({ kind: "busy" });
    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ doc: assemble(draft), comment, anonymous: anonymous || !authorName, parent: parentId, ...(creating ? { kind: doc.kind, title: doc.title } : {}), website: trap }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; id?: number; slug?: string };
      if (response.status === 409 && !creating) return setStatus({ kind: "stale", message: data.error ?? "Siden er endret etter at du begynte å redigere." });
      if (!response.ok) throw new Error(data.error ?? "Kunne ikke lagre.");
      setSaving(true);
      setDirty(false);
      router.push(pageHref ?? `/wiki/${encodeURIComponent(data.slug ?? doc.title.replace(/\s+/g, "_"))}`);
      router.refresh();
    } catch (error) {
      setStatus({ kind: "error", message: error instanceof Error ? error.message : "Kunne ikke lagre." });
    }
  };

  const [panelOpen, setPanelOpen] = useState(false);
  const busy = status.kind === "busy" || saving;
  const canOpen = canSave && (dirty || creating) && !busy;
  const openPanel = useCallback(() => {
    setStatus((current) => (current.kind === "error" ? { kind: "idle" } : current));
    setPanelOpen(true);
    if (!accountsEnabled) return;
    setAuthorName("");
    void fetch("/api/konto?status", { cache: "no-store" })
      .then(response => response.json()).then(data => setAuthorName(data.name ?? "")).catch(() => {});
  }, []);

  // ⌘S / Ctrl+S opens the save step.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (canOpen) openPanel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canOpen, openPanel]);

  const context: EditContextValue = {
    kind,
    bodyKind: bodyKind(doc),
    slug,
    draft,
    update,
    initial,
    registry,
    onValidity,
    baseImage: doc.fields.image,
    empty,
    basePosition: { lat: doc.fields.lat, lon: doc.fields.lon },
  };

  const statusText = creating ? "Fyll inn det du vet; andre kan fylle på senere. Siden lages når du lagrer." : dirty ? "Endringene er ikke lagret ennå." : "Ingen endringer ennå.";
  const activeEditor = active?.editor ?? null;
  const activeLine = Boolean(active && !active.id.startsWith("section:"));

  return (
    <EditProvider value={context}>
      <PicturesProvider pictures={pictures}>
        <div className="sticky top-[var(--sticky-top)] z-40 border-b border-border bg-card/95 shadow-sm backdrop-blur" data-edit-tools>
          <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 pt-2 sm:px-6">
            {onBack ? (
              <button type="button" onClick={onBack} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-muted" aria-label="Endre navn, type eller posisjon" title="Endre navn, type eller posisjon">
                <ArrowLeft className="size-4" aria-hidden />
              </button>
            ) : null}
            <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-accent/15 px-2.5 text-xs font-semibold text-ink">
              <Pencil className="size-3.5" aria-hidden />
              {creating ? "Ny side" : talk ? "Redigerer diskusjonen" : "Redigerer"}
            </span>
            <p className="hidden min-w-0 flex-1 truncate text-xs text-muted-foreground md:block" aria-live="polite">
              {statusText}
            </p>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <Link href={pageHref ?? "/"} className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-semibold text-ink no-underline hover:bg-muted">
                Avbryt
              </Link>
              <button
                type="button"
                onClick={() => (panelOpen ? setPanelOpen(false) : openPanel())}
                disabled={!canOpen && !panelOpen}
                aria-expanded={panelOpen}
                aria-controls={ids.panel}
                className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creating ? "Lag siden" : "Lagre"}
              </button>
            </div>
          </div>
          <Toolbar
            editor={activeEditor}
            kind={bodyKind(doc)}
            line={activeLine}
            titles={titles}
            onPicture={pictures ? () => activeEditor && !activeLine && pictures.open({ kind: "insert", editor: activeEditor }) : undefined}
            className={cn("mx-auto w-full max-w-6xl px-2 pb-1 sm:block sm:px-5", textFocused || panelOpen ? "block" : "hidden")}
          />
          {!canSave ? <p className="mx-auto max-w-6xl px-4 pb-2 text-sm text-danger-ink sm:px-6">Lagring er ikke satt opp på denne serveren.</p> : null}
          {panelOpen ? (
            <div id={ids.panel} role="dialog" aria-label="Lagre endringene" className="border-t border-border bg-card">
              <form
                className="mx-auto w-full max-w-6xl px-4 py-3 sm:px-6"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setPanelOpen(false);
                }}
              >
                {authorName && <label className="mb-2 flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={anonymous} onChange={event => setAnonymous(event.target.checked)} />
                  Lagre anonymt <span className="text-muted-foreground">Innlogget som {authorName}</span>
                </label>}
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-0 flex-1 basis-64">
                    <label htmlFor={ids.comment} className="block text-xs font-semibold text-ink">
                      Hva endret du?
                    </label>
                    <input
                      id={ids.comment}
                      autoFocus
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                      maxLength={200}
                      placeholder="Valgfritt, f.eks. «La til parkering»"
                      className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm placeholder:text-muted-foreground focus:border-ring focus:outline-none"
                    />
                  </div>
                  <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
                    <label htmlFor={ids.trap}>Ikke fyll ut</label>
                    <input id={ids.trap} tabIndex={-1} autoComplete="off" value={trap} onChange={(event) => setTrap(event.target.value)} />
                  </div>
                  <button type="submit" disabled={busy || !canSave || Boolean(problem)} className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                    {busy ? "Lagrer …" : creating ? "Lag siden" : "Lagre endringene"}
                  </button>
                  <button type="button" onClick={() => setPanelOpen(false)} className="grid size-10 place-items-center rounded-lg hover:bg-muted" aria-label="Tilbake til redigeringen" title="Tilbake til redigeringen">
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Når du lagrer, publiseres bidraget under{" "}
                  <a href={SITE_LICENCE.url} target="_blank" rel="noopener noreferrer" className="underline">
                    {SITE_LICENCE.short}
                  </a>
                  , som resten av Dykkepedia.
                </p>
                {problem ? <p className="mt-2 text-sm text-danger-ink">{problem}</p> : null}
                {status.kind === "error" ? (
                  <p role="alert" className="mt-2 text-sm text-danger-ink">
                    {status.message}
                  </p>
                ) : null}
                {status.kind === "stale" ? (
                  <p role="alert" className="mt-2 text-sm text-danger-ink">
                    {status.message} Åpne{" "}
                    <a href={`${pageHref}/rediger`} target="_blank" rel="noopener" className="font-semibold underline">
                      den nyeste versjonen i en ny fane
                    </a>{" "}
                    og legg inn endringen din der.
                  </p>
                ) : null}
              </form>
            </div>
          ) : null}
        </div>

        {talk ? (
          <article className="w-full pb-16">
            <TalkHeading title={talkTitle(doc.title, talk)} talk={talk} />
            <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
              <SectionsEditor talk className="mt-8" />
              <p className="mt-3 text-sm text-muted-foreground">{TALK_HINT}</p>
            </div>
          </article>
        ) : kind === "article" ? (
          <ArticleShell
            title={doc.title}
            summary={summary && "theme" in summary ? summary : null}
            hero={<HeroEditor />}
            heroFit={draft.image ? heroFit(draft.image) : "framed"}
          >
            <SectionsEditor />
          </ArticleShell>
        ) : (
          <EntryEditor kind={kind as EntryKind} title={doc.title} summary={summary && "region" in summary ? summary : null} />
        )}
        {picturePanel}
      </PicturesProvider>
    </EditProvider>
  );
}
