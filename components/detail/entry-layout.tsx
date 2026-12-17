/**
 * The layout of a place page and its small parts, shared by the reading
 * view (components/detail/entry-view.tsx, rendered on the server) and the
 * editor (components/edit/entry-editor.tsx, which fills the same layout
 * with fields). Nothing here holds state or reaches the server, so both can
 * import it; nothing here imports the editor, so readers never load it.
 */
import { MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { CMAS_LEVELS, depthExceedsLevel } from "@/lib/cmas";
import type { Access, DepthRange, EntryDetail, EntryKind, EntrySummary, Fact, LevelInfo, PageKind, Tag, Travel } from "@/lib/content/types";
import { tabForKind, OVERVIEW_TABS } from "@/lib/filters";
import { depthNote, formatAccess, formatDepth, formatNumber } from "@/lib/format";
import { MAX_WALK_DISTANCE, formatCoordinate, formatDegreesMinutes, formatDuration, walkMinutes } from "@/lib/geo";
import { DIVE_FIELDS, HANDLED_FIELDS, LOSS_FIELDS, SHOWN_ELSEWHERE, VESSEL_FIELDS } from "@/lib/labels";
import type { FieldChange } from "@/lib/doc/diff";
import { cn } from "@/lib/utils";
import { Callout, KindBadge, LevelRange } from "@/components/ui";
import { InlineContent } from "@/components/wiki-content";
import { PAGE_TITLE_CLASS, TitleBand, type HeroFit } from "@/components/detail/parts";
import { BeforeValue } from "@/components/detail/diff-parts";

export const WARNING_TAGS: Tag[] = ["diving_banned", "not_diveable", "not_found", "closed"];
/** Shown in the Gassfylling list when the page has one, so not repeated as chips. */
export const GAS_TAGS: Tag[] = ["gas", "nitrox", "trimix_gas"];

/** The places a kind of page is listed under in Oversikt, for the breadcrumbs. */
export function placeBreadcrumbs(kind: PageKind, summary: EntrySummary | null): Array<{ href: string; label: string }> {
  const tab = tabForKind(kind === "article" ? "dive_site" : kind);
  const tabLabel = OVERVIEW_TABS.find((item) => item.id === tab)?.label ?? "Oversikt";
  const county = summary?.region?.county;
  return [
    { href: "/oversikt", label: "Oversikt" },
    { href: `/oversikt?vis=${tab}`, label: tabLabel },
    ...(county ? [{ href: `/oversikt?vis=${tab}&fylke=${encodeURIComponent(county)}`, label: county }] : []),
  ];
}

/**
 * The page: the title band (with the page's picture), then two columns on
 * wide screens (the key facts and the text on the left, the map, detailed
 * facts and conditions on the right). On phones the facts follow the key
 * information and the map follows the introduction.
 */
export function EntryShell({
  kind,
  title,
  summary,
  breadcrumbs = true,
  compact = false,
  actions,
  hero,
  heroFit,
  top,
  intro,
  aside,
  facts,
  conditions,
  asideLabel = "Kart, fakta, forhold og kontakt",
  body,
  className,
}: {
  kind: EntryKind;
  title: string;
  summary: EntrySummary | null;
  breadcrumbs?: boolean;
  compact?: boolean;
  actions?: ReactNode;
  /** The page's picture, at the top (components/detail/parts.tsx `PageHero`). */
  hero?: ReactNode;
  /** How the picture sits in the band (`heroFit`). */
  heroFit?: HeroFit | null;
  top: ReactNode;
  intro?: ReactNode;
  aside: ReactNode;
  facts?: ReactNode;
  conditions?: ReactNode;
  asideLabel?: string;
  body: ReactNode;
  className?: string;
}) {
  const region = summary?.region;
  const place = [region?.municipality, region?.county].filter(Boolean).join(", ");
  return (
    <article className={cn("w-full pb-16", className)}>
      <TitleBand compact={compact} breadcrumbs={breadcrumbs ? placeBreadcrumbs(kind, summary) : null} hero={hero} heroFit={heroFit}>
        <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <KindBadge kind={kind} />
          {place ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-4" aria-hidden />
              {place}
            </span>
          ) : null}
        </p>
        {actions ? <div className={cn("mt-5 flex flex-wrap items-start gap-2", compact && heroFit === "framed" && "max-sm:[&_a]:px-1.5 max-sm:[&_button]:px-1.5")}>{actions}</div> : null}
      </TitleBand>

      {/* The sidebar spans both desktop rows so its height never pushes down the article.
          On phones the same facts panel follows the key facts, before the introduction. */}
      <div className="mx-auto mt-8 grid w-full max-w-6xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr] lg:gap-x-12">
        <div className="min-w-0 space-y-8 empty:hidden lg:col-start-1">{top}</div>
        <aside className="contents min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:flex-col lg:gap-6" aria-label={asideLabel}>
          {facts && <div className="min-w-0 max-lg:order-1">{facts}</div>}
          <div className="min-w-0 space-y-6 empty:hidden max-lg:order-3 lg:order-first">{aside}</div>
          {conditions && <div className="min-w-0 max-lg:order-4">{conditions}</div>}
        </aside>
        <div className="contents min-w-0 lg:col-start-1 lg:flex lg:flex-col lg:gap-8">
          {intro && <div className="min-w-0 space-y-8 empty:hidden max-lg:order-2">{intro}</div>}
          <div className="min-w-0 space-y-12 max-lg:order-5">{body}</div>
        </div>
      </div>
    </article>
  );
}

/** The grid of key facts (Nivå, Dybde, Adkomst, …): right under the title band, so only a rule below. */
export const KEY_FACTS_CLASS = "grid grid-cols-2 gap-x-6 gap-y-5 border-b border-border pb-6 sm:grid-cols-3";
/** The gas and opening hours of clubs and shops, in the key facts' place. */
export const GAS_HOURS_CLASS = "grid gap-x-10 gap-y-6 border-b border-border pb-6 sm:grid-cols-2";

/** One key fact: its name, the value, and a line under it. */
export function FactCell({
  label,
  children,
  detail,
  muted,
  className,
  change,
}: {
  label: ReactNode;
  children: ReactNode;
  detail?: ReactNode;
  muted?: boolean;
  className?: string;
  /** In a comparison: this fact changed. */
  change?: FieldChange;
}) {
  return (
    <div className={cn("min-w-0", change && "diff-cell-ins -m-2 rounded-lg p-2", className)}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className={cn("mt-1 text-base font-semibold leading-6", muted ? "font-medium text-muted-foreground" : "text-ink")}>{children}</dd>
      {detail ? <dd className="mt-0.5 text-xs leading-5 text-muted-foreground [&_a]:text-link [&_a]:underline">{detail}</dd> : null}
      {change ? (
        <dd>
          <BeforeValue change={change} />
        </dd>
      ) : null}
    </div>
  );
}

/** The level as the key facts show it. */
export function levelValue(level: LevelInfo | null): { value: ReactNode; muted: boolean } {
  if (level && level.levels.length > 0) return { value: <LevelRange levels={level.levels} />, muted: false };
  return { value: level?.raw ?? "Ikke oppgitt", muted: !level?.min };
}

/** The depth as the key facts show it. */
export function depthValue(depth: DepthRange | null): { value: string; muted: boolean } {
  const formatted = formatDepth(depth);
  return { value: formatted ?? (depth?.raw ? `«${depth.raw}»` : "Ikke oppgitt"), muted: !formatted };
}

/** The access as the key facts show it. */
export function accessValue(access: Access | null): { value: string; muted: boolean } {
  const formatted = formatAccess(access);
  return { value: formatted ?? (access?.raw || "Ikke oppgitt"), muted: !formatted };
}

/** Drive time from the nearest town and the walk from the road, worked out from the position (never typed). */
export function TravelCells({ access, travel, detail }: { access: Access | null; travel: Travel | null; detail?: string }) {
  const walk = walkMinutes(travel?.roadDistance, Boolean(access?.shore));
  let walkValue: string | null = null;
  let walkDetail: string | undefined;
  if (access?.boat && !access.shore) {
    walkValue = "Båtdykk";
  } else if (walk !== null) {
    walkValue = walk <= 1 ? "Rett ved veien" : `ca. ${walk} min`;
    walkDetail = "Anslått fra avstand til vei";
  } else if (travel && travel.roadDistance > MAX_WALK_DISTANCE) {
    walkValue = "Langt fra vei";
    walkDetail = `Over ${formatNumber(MAX_WALK_DISTANCE / 1000)} km i luftlinje til nærmeste bilvei`;
  }
  return (
    <>
      <FactCell label="Kjøretid" muted={!travel} detail={detail ?? (travel ? `Fra ${travel.city} sentrum, ${formatNumber(travel.driveKm, 0)} km` : undefined)}>
        {travel ? formatDuration(travel.driveMinutes) : "Ukjent"}
      </FactCell>
      <FactCell label="Gange" muted={!walkValue} detail={detail ? undefined : walkDetail}>
        {walkValue ?? "Ukjent"}
      </FactCell>
    </>
  );
}

/** How a depth value is meant: a range is shallowest to deepest; one number is not specified further. */
export function depthDetail(depth: EntryDetail["depth"]): string | undefined {
  if (!depth) return undefined;
  const note = depthNote(depth);
  if (note) return note;
  if (depth.min !== null && depth.max !== null && depth.min !== depth.max) return depth.open ? "Grunnest – dypest, og dypere" : "Grunnest – dypest";
  if (depth.max !== null) return depth.open ? "Og dypere" : "Uklart om grunnest eller dypest";
  return depth.raw ? `«${depth.raw}»` : undefined;
}

/**
 * Warnings at the top of a place: from its tags, a depth beyond its level,
 * and its notes («Merknader»). The editor passes the notes as a field.
 */
export function Warnings({ page, notes }: { page: Pick<EntryDetail, "kind" | "tags" | "depth" | "level" | "notes">; notes?: ReactNode }) {
  const minDepth = page.depth?.min ?? null;
  const level = page.level?.min ?? null;
  const exceeded = depthExceedsLevel(minDepth, level);
  const items: ReactNode[] = [];

  if (page.tags.includes("diving_banned")) items.push(<Callout key="ban" tone="danger" title="Dykkeforbud" />);
  if (page.tags.includes("not_diveable")) items.push(<Callout key="nodive" tone="warn" title="Ikke dykkbart" />);
  if (page.tags.includes("not_found")) items.push(<Callout key="notfound" tone="warn" title={page.kind === "wreck" ? "Vraket er ikke funnet" : "Ikke funnet"} />);
  if (page.tags.includes("closed")) items.push(<Callout key="closed" tone="warn" title="Nedlagt" />);
  if (exceeded !== null && level) {
    items.push(
      <Callout key="depth" tone="warn" title={`Dypere enn ${CMAS_LEVELS[level].name}`}>
        Grunneste del er {formatNumber(minDepth ?? 0)} m. {CMAS_LEVELS[level].name} er sertifisert ned til {exceeded} m.
      </Callout>
    );
  }
  if (notes !== undefined) items.push(<div key="notes">{notes}</div>);
  else if (page.notes && page.notes.length > 0) {
    items.push(
      <Callout key="notes" tone="warn" title="Merknader">
        <InlineContent nodes={page.notes} />
      </Callout>
    );
  }
  return items.length > 0 ? <div className="space-y-3">{items}</div> : null;
}

export type FactGroup = "vessel" | "loss" | "dive" | "rest";

export const FACT_GROUP_TITLE = (group: FactGroup, kind: PageKind) =>
  group === "vessel" ? "Skipet" : group === "loss" ? "Forliset" : group === "dive" ? (kind === "wreck" ? "Dykket" : "Stedet") : "Annet";

/** Keys of the fact tables, in their order. `dybde` is draught on wrecks (in "Skipet") and water depth elsewhere (in the key facts). */
export function groupKeys(kind: PageKind): Record<FactGroup, readonly string[]> {
  const isWreck = kind === "wreck";
  return {
    vessel: isWreck ? VESSEL_FIELDS : [],
    loss: isWreck ? LOSS_FIELDS : [],
    dive: DIVE_FIELDS.filter((key) => !SHOWN_ELSEWHERE.has(key) && key !== "dybde"),
    rest: [],
  };
}

/** The table a fact row is shown in; null when the page shows it elsewhere or not at all. */
export function factGroup(key: string, kind: PageKind): FactGroup | null {
  const keys = groupKeys(kind);
  if (keys.vessel.includes(key)) return "vessel";
  if (keys.loss.includes(key)) return "loss";
  if (keys.dive.includes(key)) return "dive";
  if (HANDLED_FIELDS.has(key) || SHOWN_ELSEWHERE.has(key) || key === "dybde") return null;
  return "rest";
}

/** The fact rows by table, each table in the order of its keys (the rest as stored). */
export function groupFacts<T extends Pick<Fact, "key">>(facts: T[], kind: PageKind): Record<FactGroup, T[]> {
  const keys = groupKeys(kind);
  const byKey = new Map(facts.map((fact) => [fact.key, fact]));
  const pick = (list: readonly string[]) => list.filter((key) => byKey.has(key)).map((key) => byKey.get(key)!);
  const vessel = pick(keys.vessel);
  const loss = pick(keys.loss);
  const dive = pick(keys.dive);
  const used = new Set([...vessel, ...loss, ...dive].map((fact) => fact.key));
  const rest = facts.filter((fact) => !used.has(fact.key) && factGroup(fact.key, kind) === "rest");
  return { vessel, loss, dive, rest };
}

/** A position as degrees and minutes, with decimal degrees under. */
export function Coordinates({ lat, lon, children }: { lat: number; lon: number; children?: ReactNode }) {
  return (
    <p className="text-sm font-semibold leading-5 text-ink tabular">
      {formatDegreesMinutes(lat, "lat")}
      <br />
      {formatDegreesMinutes(lon, "lon")}
      <span className="mt-1 block text-xs font-normal text-muted-foreground">
        {formatCoordinate(lat, "lat")}, {formatCoordinate(lon, "lon")}
      </span>
      {children}
    </p>
  );
}
