"use client";

/**
 * A place (dive site, wreck, club, shop) edited on the page itself: the
 * reading layout (components/detail/entry-layout.tsx) with every fact
 * editable where the page shows it. Level, depth and access open a panel
 * under their row, since their choices do not fit a cell on a phone;
 * everything else is edited in place. Facts the page does not show (the
 * typed wreck facts, hidden fact rows) keep their stored values.
 */
import dynamic from "next/dynamic";
import { Pencil, Plus, X } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { CMAS_LEVELS, LEVEL_ORDER, type CmasLevel } from "@/lib/cmas";
import type { Contact, EntryKind, EntrySummary, GasInfo, Tag } from "@/lib/content/types";
import { type FactRow, factSuggestions, newFactRowId } from "@/lib/doc/edit-state";
import { TAG_LABEL } from "@/lib/labels";
import { accessNote, depthNote, formatAccess, formatDepth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Chip } from "@/components/ui";
import {
  Coordinates,
  EntryShell,
  FACT_GROUP_TITLE,
  type FactGroup,
  FactCell,
  GAS_HOURS_CLASS,
  GAS_TAGS,
  KEY_FACTS_CLASS,
  TravelCells,
  Warnings,
  accessValue,
  depthValue,
  factGroup,
  groupKeys,
  levelValue,
} from "@/components/detail/entry-layout";
import { FactsPanel } from "@/components/detail/facts-panel";
import { heroFit } from "@/components/detail/parts";
import { Check, EDITABLE, LineField, NumberField, TextField, inputClass, useEdit } from "@/components/edit/edit-context";
import { HeroEditor, SectionsEditor } from "@/components/edit/page-parts";
import { AddressSearch } from "@/components/edit/address-search";

const PositionMap = dynamic(() => import("@/components/edit/position-map"), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-lg bg-muted" />,
});

/** The tags offered per kind; tags a page already has are offered too. */
const PLACE_TAGS: Record<EntryKind, Tag[]> = {
  dive_site: ["boat_ramp", "freshwater", "altitude", "current", "cave", "kids", "lodging", "webcam", "diving_banned", "not_diveable", "abroad"],
  wreck: ["freshwater", "altitude", "current", "cave", "diving_banned", "not_found", "not_diveable", "abroad"],
  club: ["lodging", "kids", "closed", "abroad"],
  shop: ["webshop", "lodging", "closed", "abroad"],
};

const POSITION_HINT: Record<EntryKind, string> = {
  dive_site: "Der man går i vannet.",
  wreck: "Der vraket ligger.",
  club: "Der klubben holder til.",
  shop: "Der butikken holder til.",
};

const EMPTY_GAS: GasInfo = { air: false, nitrox: false, trimix: false, argon: false, continuous: false, notes: null };
const EMPTY_CONTACT: Contact = { website: null, facebook: null, phone: null, email: null, visitAddress: null, postAddress: null, orgNumber: null };

export function EntryEditor({ kind, title, summary }: { kind: EntryKind; title: string; summary: EntrySummary | null }) {
  const { draft } = useEdit();
  return (
    <EntryShell
      kind={kind}
      title={title}
      summary={summary}
      hero={<HeroEditor />}
      heroFit={draft.image ? heroFit(draft.image) : "framed"}
      asideLabel="Posisjon, fakta og kontakt"
      top={<EntryFields kind={kind} summary={summary} />}
      aside={<PositionFields kind={kind} />}
      facts={<FactsPanel><FactTablesEditor kind={kind} /></FactsPanel>}
      body={
        <section aria-label="Beskrivelse">
          <SectionsEditor />
        </section>
      }
    />
  );
}

export function EntryFields({ kind, summary }: { kind: EntryKind; summary: EntrySummary | null }) {
  const { draft } = useEdit();
  return (
    <>
      <Warnings page={{ kind, tags: draft.tags, depth: draft.depth, level: draft.level, notes: null }} notes={<NotesField />} />
      {kind === "dive_site" || kind === "wreck" ? <KeyFactsEditor summary={summary} /> : <GasAndHoursEditor />}
      <TagsEditor kind={kind} />
    </>
  );
}

export function PositionFields({ kind }: { kind: EntryKind }) {
  return (
    <>
      <PositionEditor kind={kind} />
      {kind === "club" || kind === "shop" ? <ContactEditor /> : null}
    </>
  );
}

/* Top of the page --------------------------------------------------------------- */

/** «Merknader»: the warning everyone should read before diving, edited inside its callout. */
function NotesField() {
  return (
    <div role="note" className="rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm leading-6 text-warn-ink">
      <p className="font-semibold">Merknader</p>
      <LineField id="notes" label="Merknader" hint="Viktig å vite før dykket: båttrafikk, strøm, forbud." className="mt-1 border-warn/50 bg-transparent hover:bg-card/60" editorClassName="prose-sm text-warn-ink [&_p]:leading-6" />
    </div>
  );
}

type Panel = "level" | "depth" | "access";

/** Nivå, Dybde, Adkomst, Kjøretid, Gange and Parkering, as on the page. */
function KeyFactsEditor({ summary }: { summary: EntrySummary | null }) {
  const { draft, update, onValidity, basePosition } = useEdit();
  const [open, setOpen] = useState<Panel | null>(null);
  const panelId = useId();
  const moved = draft.lat !== basePosition.lat || draft.lon !== basePosition.lon;

  const toggleLevel = (level: CmasLevel) => {
    const current = draft.level?.levels ?? [];
    const levels = LEVEL_ORDER.filter((item) => (item === level ? !current.includes(item) : current.includes(item)));
    update({ level: levels.length ? { levels, min: levels[0], raw: null, conflict: false } : null });
  };
  const depthText = formatDepth(draft.depth) ? depthNote(draft.depth) : draft.depth?.raw;
  const accessText = formatAccess(draft.access) ? accessNote(draft.access) : draft.access?.raw;
  const setDepth = (change: { min?: number | null; max?: number | null; open?: boolean; raw?: string }) => {
    const next = { min: draft.depth?.min ?? null, max: draft.depth?.max ?? null, open: draft.depth?.open ?? false, raw: depthText ?? "", ...change };
    update({ depth: next.min === null && next.max === null && !next.open && !next.raw ? null : next });
  };
  const setAccess = (change: { shore?: boolean; boat?: boolean; raw?: string }) => {
    const next = { shore: draft.access?.shore ?? false, boat: draft.access?.boat ?? false, raw: accessText ?? "", ...change };
    update({ access: next.shore || next.boat || next.raw ? next : null });
  };

  const level = levelValue(draft.level);
  const depth = depthValue(draft.depth);
  const access = accessValue(draft.access);
  const inverted = draft.depth && draft.depth.min !== null && draft.depth.max !== null && draft.depth.min > draft.depth.max;

  const cell = (name: Panel, label: string, value: { value: ReactNode; muted: boolean }, problem = false) => (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        <button
          type="button"
          aria-expanded={open === name}
          aria-controls={open === name ? panelId : undefined}
          onClick={() => setOpen(open === name ? null : name)}
          className={cn(
            EDITABLE,
            "-mx-2 flex min-h-9 w-[calc(100%+1rem)] items-center gap-2 px-2 py-1 text-left text-base leading-6",
            value.muted ? "font-medium text-muted-foreground" : "font-semibold text-ink",
            open === name && "border-solid border-ring bg-card",
            problem && "border-solid border-danger"
          )}
        >
          <span className="min-w-0 flex-1">{value.value}</span>
          <Pencil className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="sr-only">Endre {label.toLocaleLowerCase("nb-NO")}</span>
        </button>
      </dd>
      {name === "access" && accessNote(draft.access) ? <dd className="text-xs leading-5 text-muted-foreground">{accessText}</dd> : null}
      {name === "depth" && depthNote(draft.depth) ? <dd className="text-xs leading-5 text-muted-foreground">{depthText}</dd> : null}
    </div>
  );

  const panel = (name: Panel, label: string, children: ReactNode) =>
    open === name ? (
      <div className="col-span-full">
        <dt className="sr-only">{label}</dt>
        <dd id={panelId} role="group" aria-label={label} className="rounded-xl border border-border bg-card p-4 shadow-panel">
          {children}
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={() => setOpen(null)} className="h-9 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-ink hover:bg-muted">
              Ferdig
            </button>
          </div>
        </dd>
      </div>
    ) : null;

  return (
    <dl className={cn(KEY_FACTS_CLASS, "grid-flow-row-dense")}>
      {cell("level", "Nivå", level)}
      {panel(
        "level",
        "Nivå",
        <>
          <p className="text-sm font-semibold text-ink">Nivå</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {LEVEL_ORDER.map((item) => (
              <Chip key={item} active={draft.level?.levels.includes(item) ?? false} onClick={() => toggleLevel(item)} title={CMAS_LEVELS[item].description ?? undefined}>
                {CMAS_LEVELS[item].name}
              </Chip>
            ))}
          </div>
          {draft.level?.raw && draft.level.levels.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">Står nå: «{draft.level.raw}»</p> : null}
        </>
      )}
      {cell("depth", "Dybde", depth, Boolean(inverted))}
      {panel(
        "depth",
        "Dybde",
        <>
          <p className="text-sm font-semibold text-ink">Dybde</p>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            <NumberField label="Grunnest" unit="m" value={draft.depth?.min ?? null} onChange={(min) => setDepth({ min })} onValidity={(valid) => onValidity("depthMin", valid)} className="w-28" />
            <NumberField label="Dypest" unit="m" value={draft.depth?.max ?? null} onChange={(max) => setDepth({ max })} onValidity={(valid) => onValidity("depthMax", valid)} className="w-28" />
            <div className="pb-2.5">
              <Check label="Og dypere" checked={draft.depth?.open ?? false} onChange={(value) => setDepth({ open: value })} />
            </div>
          </div>
          {inverted ? <p className="mt-1 text-xs text-danger-ink">Grunnest kan ikke være dypere enn dypest.</p> : null}
          <TextField className="mt-3" label="Merknad om dybde" value={draft.depth?.raw ?? null} onChange={raw => setDepth({ raw: raw ?? "" })} maxLength={200} />
        </>
      )}
      {cell("access", "Adkomst", access)}
      {panel(
        "access",
        "Adkomst",
        <>
          <p className="text-sm font-semibold text-ink">Adkomst</p>
          <div className="mt-2 flex flex-wrap gap-5">
            <Check label="Fra land" checked={draft.access?.shore ?? false} onChange={(shore) => setAccess({ shore })} />
            <Check label="Fra båt" checked={draft.access?.boat ?? false} onChange={(boat) => setAccess({ boat })} />
          </div>
          <TextField className="mt-3" label="Merknad om adkomst" value={draft.access?.raw ?? null} onChange={raw => setAccess({ raw: raw ?? "" })} maxLength={200} />
        </>
      )}
      <TravelCells access={draft.access} travel={summary?.travel ?? null} detail={moved ? "Regnes ut på nytt når du lagrer" : undefined} />
      <FactCell label="Parkering" muted={false}>
        <LineField id="parking" label="Parkering" hint="Hvor parkerer man?" editorClassName="text-base font-semibold text-ink [&_p]:leading-6" />
      </FactCell>
    </dl>
  );
}

/** Gassfylling and Åpningstider of a club or shop, where the page lists them. */
function GasAndHoursEditor() {
  const { draft, update } = useEdit();
  const gas = draft.gas ?? EMPTY_GAS;
  const setGas = (change: Partial<GasInfo>) => update({ gas: { ...gas, ...change } });
  const gases: Array<[keyof Omit<GasInfo, "notes">, string]> = [
    ["air", "Luft"],
    ["nitrox", "Nitrox"],
    ["trimix", "Trimix"],
    ["argon", "Argon"],
    ["continuous", "Kontinuerlig blanding"],
  ];
  const hours = draft.openingHours;
  const setRow = (index: number, change: Partial<{ label: string; value: string }>) => update({ openingHours: hours.map((row, i) => (i === index ? { ...row, ...change } : row)) });
  return (
    <div className={GAS_HOURS_CLASS}>
      <section>
        <h2 className="text-sm font-semibold text-ink">Gassfylling</h2>
        <ul className="mt-2 space-y-1.5">
          {gases.map(([key, label]) => (
            <li key={key}>
              <Check label={label} checked={gas[key]} onChange={(value) => setGas({ [key]: value })} className={gas[key] ? "font-semibold text-ink" : "text-muted-foreground"} />
            </li>
          ))}
        </ul>
        <TextField className="mt-3" label="Merknad om fylling" value={gas.notes} onChange={(notes) => setGas({ notes })} placeholder="Ring først. Fylling torsdager 18–20." />
      </section>
      <section>
        <h2 className="text-sm font-semibold text-ink">Åpningstider</h2>
        <div className="mt-2 grid gap-2">
          {hours.map((row, index) => (
            <div key={index} className="flex gap-2">
              <input value={row.label} onChange={(event) => setRow(index, { label: event.target.value })} placeholder="Mandag–fredag" aria-label="Dager" className={cn(inputClass, "h-9 w-24 shrink-0 sm:w-32")} />
              <input value={row.value} onChange={(event) => setRow(index, { value: event.target.value })} placeholder="10–17" aria-label="Tid" className={cn(inputClass, "h-9 min-w-0 flex-1")} />
              <RemoveButton label="Fjern raden" onClick={() => update({ openingHours: hours.filter((_, i) => i !== index) })} />
            </div>
          ))}
          <AddButton onClick={() => update({ openingHours: [...hours, { label: "", value: "" }] })}>Legg til åpningstid</AddButton>
        </div>
      </section>
    </div>
  );
}

/** «Kjennetegn»: the tags as chips that switch on and off. */
function TagsEditor({ kind }: { kind: EntryKind }) {
  const { draft, update } = useEdit();
  const choices = [...PLACE_TAGS[kind], ...draft.tags.filter((tag) => !PLACE_TAGS[kind].includes(tag) && !GAS_TAGS.includes(tag))];
  const toggle = (tag: Tag) => update({ tags: draft.tags.includes(tag) ? draft.tags.filter((item) => item !== tag) : [...draft.tags, tag].sort() });
  return (
    <div className="-mt-4">
      <p className="text-xs font-medium text-muted-foreground">Kjennetegn</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Kjennetegn">
        {choices.map((tag) => (
          <Chip key={tag} active={draft.tags.includes(tag)} onClick={() => toggle(tag)}>
            {TAG_LABEL[tag] ?? tag}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/* Side column --------------------------------------------------------------------- */

function PositionEditor({ kind }: { kind: EntryKind }) {
  const { draft, update, onValidity } = useEdit();
  const half = (draft.lat === null) !== (draft.lon === null);
  return (
    <section aria-label="Posisjon" className="space-y-3">
      <AddressSearch onPick={(lat, lon) => update({ lat, lon })} />
      <PositionMap lat={draft.lat} lon={draft.lon} onChange={(lat, lon) => update({ lat, lon })} />
      <p className="text-xs text-muted-foreground">{POSITION_HINT[kind]}</p>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Breddegrad (nord)" value={draft.lat} onChange={(lat) => update({ lat })} onValidity={(valid) => onValidity("lat", valid)} />
        <NumberField label="Lengdegrad (øst)" value={draft.lon} onChange={(lon) => update({ lon })} onValidity={(valid) => onValidity("lon", valid)} />
      </div>
      {half ? <p className="text-xs text-danger-ink">Fyll inn både bredde- og lengdegrad, eller ingen av dem.</p> : null}
      {draft.lat !== null && draft.lon !== null ? <Coordinates lat={draft.lat} lon={draft.lon} /> : null}
    </section>
  );
}

function ContactEditor() {
  const { draft, update } = useEdit();
  const contact = draft.contact ?? EMPTY_CONTACT;
  const set = (change: Partial<Contact>) => update({ contact: { ...contact, ...change } });
  return (
    <section aria-labelledby="kontakt" className="border-t border-border pt-4">
      <h2 id="kontakt" className="text-sm font-semibold text-ink">
        Kontakt
      </h2>
      <div className="mt-3 grid gap-3">
        <TextField label="Nettside" type="url" value={contact.website} onChange={(website) => set({ website })} placeholder="https://" />
        <TextField label="Facebook" type="url" value={contact.facebook} onChange={(facebook) => set({ facebook })} placeholder="https://facebook.com/…" />
        <TextField label="Telefon" type="tel" value={contact.phone} onChange={(phone) => set({ phone })} />
        <TextField label="E-post" type="email" value={contact.email} onChange={(email) => set({ email })} />
        <TextField label="Besøksadresse" value={contact.visitAddress} onChange={(visitAddress) => set({ visitAddress })} />
        <TextField label="Postadresse" value={contact.postAddress} onChange={(postAddress) => set({ postAddress })} />
        <TextField label="Org.nr." value={contact.orgNumber} onChange={(orgNumber) => set({ orgNumber })} />
      </div>
    </section>
  );
}

/* Fakta ------------------------------------------------------------------------------- */

/** The tables each kind always offers; a table with rows shows whatever the kind. */
const HOME_GROUPS: Record<EntryKind, FactGroup[]> = {
  wreck: ["vessel", "loss", "dive", "rest"],
  dive_site: ["dive", "rest"],
  club: ["rest"],
  shop: ["rest"],
};

/**
 * The fact tables (Skipet, Forliset, Dykket or Stedet, Annet) and Liv. A row
 * stays in its table while edited; one added under a table gets that
 * table's usual names offered, and goes where its name belongs when saved.
 */
export function FactTablesEditor({ kind }: { kind: EntryKind }) {
  const { draft, update } = useEdit();
  const [placed, setPlaced] = useState<Record<string, FactGroup>>({});
  const [added, setAdded] = useState<string | null>(null);
  const keys = groupKeys(kind);
  const groupOf = (fact: FactRow): FactGroup | null => (fact.key === "" ? (placed[fact.id] ?? "rest") : factGroup(fact.key, kind));
  const rowsOf = (group: FactGroup) => {
    const order = keys[group];
    const rows = draft.facts.filter((fact) => groupOf(fact) === group);
    const rank = (fact: FactRow) => (fact.key === "" ? Number.MAX_SAFE_INTEGER : order.includes(fact.key) ? order.indexOf(fact.key) : order.length);
    return rows.map((fact, index) => ({ fact, index })).sort((a, b) => rank(a.fact) - rank(b.fact) || a.index - b.index).map((item) => item.fact);
  };
  const groups = (["vessel", "loss", "dive", "rest"] as const).filter((group) => HOME_GROUPS[kind].includes(group) || rowsOf(group).length > 0);
  const suggestions = factSuggestions(kind);
  const showLife = kind === "dive_site" || kind === "wreck" || draft.life.length > 0;

  const add = (group: FactGroup) => {
    const id = newFactRowId();
    setPlaced((current) => ({ ...current, [id]: group }));
    setAdded(id);
    update({ facts: [...draft.facts, { id, key: "", label: "" }] });
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6">
      {groups.map((group) => (
        <FactTableEditor
          key={group}
          title={FACT_GROUP_TITLE(group, kind)}
          rows={rowsOf(group)}
          suggestions={suggestions.filter((item) => factGroup(item.key, kind) === group)}
          focusId={added}
          onAdd={() => add(group)}
        />
      ))}
      {showLife ? <LifeEditor /> : null}
    </div>
  );
}

function FactTableEditor({ title, rows, suggestions, focusId, onAdd }: { title: string; rows: FactRow[]; suggestions: Array<{ key: string; label: string }>; focusId: string | null; onAdd: () => void }) {
  const { draft, update } = useEdit();
  const listId = useId();
  const setLabel = (id: string, label: string) => update({ facts: draft.facts.map((item) => (item.id === id ? { ...item, label } : item)) });
  return (
    <section>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {suggestions.length > 0 ? (
        <datalist id={listId}>
          {suggestions.map((item) => (
            <option key={item.key} value={item.label} />
          ))}
        </datalist>
      ) : null}
      <div className="mt-2 divide-y divide-border border-y border-border text-sm" role="group" aria-label={title}>
        {rows.map((fact) => (
          <div key={fact.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_2rem] items-start gap-x-2 py-1.5">
            <input
              value={fact.label}
              onChange={(event) => setLabel(fact.id, event.target.value)}
              autoFocus={fact.id === focusId}
              list={suggestions.length > 0 ? listId : undefined}
              placeholder="Navn"
              aria-label="Hva"
              className="-ml-2 h-8 min-w-0 rounded-md border border-dashed border-transparent bg-transparent px-2 text-sm text-muted-foreground hover:border-ink/25 focus:border-solid focus:border-ring focus:bg-card focus:text-foreground focus:outline-none"
            />
            <LineField id={`fact:${fact.id}`} label={fact.label || "Verdi"} hint="Verdi" className="mx-0" editorClassName="prose-sm text-foreground [&_p]:leading-6" />
            <RemoveButton label={`Fjern ${fact.label || "raden"}`} onClick={() => update({ facts: draft.facts.filter((item) => item.id !== fact.id) })} />
          </div>
        ))}
      </div>
      <AddButton onClick={onAdd} className="mt-1">
        Legg til i {title.toLocaleLowerCase("nb-NO")}
      </AddButton>
    </section>
  );
}

function LifeEditor() {
  const { draft, update } = useEdit();
  const [species, setSpecies] = useState("");
  const add = () => {
    const names = species
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name && !draft.life.includes(name));
    if (names.length) update({ life: [...draft.life, ...names] });
    setSpecies("");
  };
  return (
    <section>
      <h3 className="text-sm font-semibold text-ink">Liv</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {draft.life.map((name) => (
          <span key={name} className="inline-flex h-7 items-center gap-1 rounded-full bg-muted pl-3 pr-1 text-sm">
            {name}
            <button type="button" onClick={() => update({ life: draft.life.filter((item) => item !== name) })} className="grid size-6 place-items-center rounded-full hover:bg-card" aria-label={`Fjern ${name}`}>
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
        <input
          value={species}
          onChange={(event) => setSpecies(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              add();
            }
          }}
          onBlur={add}
          placeholder="Legg til art …"
          aria-label="Legg til art"
          className="h-7 w-36 rounded-full border border-dashed border-ink/30 bg-transparent px-3 text-sm focus:border-solid focus:border-ring focus:outline-none"
        />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Skill flere med komma.</p>
    </section>
  );
}

/* Small buttons -------------------------------------------------------------------------- */

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-ink" aria-label={label} title={label}>
      <X className="size-4" aria-hidden />
    </button>
  );
}

function AddButton({ onClick, children, className }: { onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn("inline-flex h-8 w-fit items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-link hover:bg-muted", className)}>
      <Plus className="size-4" aria-hidden />
      {children}
    </button>
  );
}
