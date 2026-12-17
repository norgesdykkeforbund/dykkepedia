import { escapedAnchor } from "@/lib/wiki-namespaces";
import { FactsPanel } from "@/components/detail/facts-panel";
import type { RenderArea } from "@/components/edit/edit-area";
import { getImportedDoc } from "@/lib/content/load";
import { ContentsMenu, contentsHeadings } from "@/components/detail/contents";
import { Check, Globe, History, LayoutPanelTop, Mail, Map as MapIcon, MapPinOff, Navigation, Phone, X } from "lucide-react";
import Link from "@/components/hover-prefetch-link";
import { clubHref, clubSiteOfClub } from "@/lib/club-sites";
import { CMAS_LEVELS } from "@/lib/cmas";
import type { EntryDetail, EntrySummary, Fact, ImageInfo } from "@/lib/content/types";
import { pictureKey } from "@/lib/media-url";
import type { TimelinePicture } from "@/lib/checkins/timeline";
import type { Block } from "@/lib/doc/model";
import { accessNote, formatDate } from "@/lib/format";
import { directionsUrl, formatDuration } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { TagBadge } from "@/components/ui";
import { sectionAliases } from "@/lib/content/section-aliases";
import { ConditionsSection } from "@/components/conditions/conditions-section";
import { InlineContent, WikiContent } from "@/components/wiki-content";
import { EditLink, FactTable, PageHero, SectionHeading, heroFit } from "@/components/detail/parts";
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
  WARNING_TAGS,
  Warnings,
  accessValue,
  depthDetail,
  depthValue,
  groupFacts,
  levelValue,
} from "@/components/detail/entry-layout";
import { TalkLink } from "@/components/detail/talk-view";
import { TravelFromMe } from "@/components/detail/travel-from-me";
import { SiteMap } from "@/components/map/site-map";
import { Comments } from "@/components/community/comments";
import { VoteButtons } from "@/components/community/vote-buttons";
import type { MapPoint } from "@/components/map/gl";
import { Changelog, HistoryLink } from "@/components/detail/changelog";
import { BeforeValue, ChangedFacts } from "@/components/detail/diff-parts";
import type { FieldChange } from "@/lib/doc/diff";
import { TAG_LABEL } from "@/lib/labels";
import type { Version } from "@/lib/version";

/** Drop the hero image from the body so it is not shown twice. */
export function withoutImage(blocks: Block[], hero: ImageInfo | null): Block[] {
  const key = hero ? pictureKey(hero) : null;
  if (!key) return blocks;
  return blocks.flatMap((block): Block[] => {
    if (block.type === "image") return pictureKey(block.image) === key ? [] : [block];
    if (block.type !== "gallery") return [block];
    const images = block.images.filter((image) => pictureKey(image) !== key);
    if (images.length === 0) return [];
    if (images.length === 1) return [{ type: "image", image: images[0], float: "none", framed: false }];
    return [{ ...block, images }];
  });
}

type Props = {
  edit?: RenderArea;
  page: EntryDetail;
  summary: EntrySummary | null;
  /** Other places near this one, for the map. */
  nearby?: MapPoint[];
  /** The page's and the archive's pictures, for the photo timeline of dive sites and wrecks (lib/content/archive-files.ts). */
  pictures?: TimelinePicture[];
  /** Rendering an unsaved edit: no live data, no map, no edit links. */
  preview?: boolean;
  /** A version from the history (with `preview`): the facts that changed against the version compared with, none when shown alone. */
  changes?: FieldChange[];
  /** Every version of the page, newest first, for the changelog. */
  versions?: Version[];
  /** The page's discussion (components/detail/talk-view.tsx). */
  talk?: { slug: string; exists: boolean } | null;
};

export function EntryView({ page, summary, nearby = [], pictures = [], preview = false, changes, versions, talk = null, edit }: Props) {
  const kind = page.kind === "article" ? "dive_site" : page.kind;
  const isDive = kind === "dive_site" || kind === "wreck";
  const hasPosition = page.lat !== null && page.lon !== null;
  const freshwater = page.tags.includes("freshwater") || page.tags.includes("altitude");
  const infoTags = page.tags.filter((tag) => !WARNING_TAGS.includes(tag) && !(page.gas && GAS_TAGS.includes(tag)));
  const blocks = withoutImage(page.blocks, page.image);
  // Keep the introduction ahead of the map on phones as well as on desktop.
  const firstHeading = page.freeBody ? blocks.findIndex((block) => block.type === "heading") : 0;
  const lead = firstHeading > 0 ? blocks.slice(0, firstHeading) : [];
  const body = blocks.slice(lead.length);
  const headings = contentsHeadings(body);
  const aliases = page.freeBody || preview ? sectionAliases(page.kind, body, preview ? undefined : getImportedDoc(page.slug)?.doc.sections[0]?.blocks) : undefined;
  const authorAnchors = new Set(aliases ? [...aliases.values()].flat() : []);
  const field: RenderArea = edit ?? ((_, content) => content);
  const editHref = `/wiki/${encodeURIComponent(page.slug)}/rediger`;
  const changed = new Map((changes ?? []).map((change) => [change.key, change]));
  const tagChange = changed.get("tags");
  const groups = groupFacts(page.facts, page.kind);
  const hasFacts = page.life.length > 0 || Object.values(groups).some(rows => rows.length > 0);

  return (
    <EntryShell
      kind={kind}
      title={page.title}
      summary={summary}
      breadcrumbs={!preview}
      compact={page.freeBody}
      hero={page.image ? field("image", <PageHero image={page.image} caption={page.imageCaption} mark={changed.has("image") ? "diff-frame-ins" : undefined} />) : null}
      heroFit={page.image ? heroFit(page.image) : null}
      actions={
        preview ? null : (
          <>
            <VoteButtons slug={page.slug} />
            {talk ? <TalkLink talk={talk} /> : null}
            <EditLink slug={page.slug} editing={!!edit} />
            {versions && versions.length > 0 ? <HistoryLink slug={page.slug} count={versions.length} /> : null}
          </>
        )
      }
      top={
        <>
          {field("facts", <>
            <Warnings page={page} />
            {isDive ? <DiveFacts page={page} summary={preview ? null : summary} changed={changed} /> : <GasAndHours page={page} />}
            {infoTags.length > 0 || tagChange?.removed?.length ? (
              <ul className="-mt-4 flex flex-wrap gap-1.5" aria-label="Kjennetegn">
                {infoTags.map((tag) => (
                  <li key={tag} className={tagChange?.added?.includes(TAG_LABEL[tag]) ? "diff-frame-ins rounded-full" : undefined}>
                    <TagBadge tag={tag} />
                  </li>
                ))}
                {tagChange?.removed?.map((label) => (
                  <li key={label} className="inline-flex h-7 items-center rounded-full px-1 text-sm">
                    <del className="diff-del">{label}</del>
                  </li>
                ))}
              </ul>
            ) : null}
          </>)}
        </>
      }
      intro={
        <>
          {headings.length >= 3 ? <ContentsMenu headings={headings} className={page.freeBody ? "sm:[&_ol]:columns-2" : undefined} /> : null}
          {lead.length > 0 ? field("lead", <WikiContent blocks={lead} className="place-intro" />)
            : edit && page.freeBody && page.blocks.findIndex(block => block.type === "heading") > 0 ? edit("lead") : null}
        </>
      }
      aside={
        <>
          {changes ? <ChangedFacts changes={changes} /> : null}
          {field("position", <>
            {hasPosition ? (
              <PositionBlock anchor={page.freeBody && !preview && !authorAnchors.has("Kart_med_sjøkart") ? "Kart_med_sjøkart" : undefined} page={page} summary={summary} nearby={nearby} preview={preview} past={changes !== undefined} moved={changed.get("position")} />
            ) : preview ? null : (
              <div className="grid aspect-[4/3] place-items-center rounded-xl border border-dashed border-border px-6 text-center text-sm text-muted-foreground">
                <p>
                  <MapPinOff className="mx-auto mb-2 size-5" aria-hidden />
                  Ingen posisjon.{" "}
                  <Link href={editHref} className="font-semibold text-link underline underline-offset-2">
                    Legg den til
                  </Link>
                </p>
              </div>
            )}
            {page.contact ? <ContactBlock page={page} /> : null}
          </>)}
        </>
      }
      facts={hasFacts ? (
        <FactsPanel>
          {field("tables", <FactSections page={page} groups={groups} lifeChange={changed.get("life")} />)}
        </FactsPanel>
      ) : null}
      conditions={isDive && hasPosition && !preview ? (
        <ConditionsSection slug={page.slug} coastal={!freshwater} id={page.freeBody && !authorAnchors.has("Værvarsel") ? "Værvarsel" : undefined} />
      ) : null}
      body={
        <>
          {field("text", body.length > 0 ? (
            <section aria-label="Beskrivelse">
              {!page.freeBody && body[0]?.type !== "heading" ? <SectionHeading className="mb-4">Beskrivelse</SectionHeading> : null}
              <WikiContent
                blocks={body}
                aliases={aliases}
                className="[&>h2:first-child]:mt-0"
              />
            </section>
          ) : null)}

          {edit && !hasFacts && edit("tables")}
          {edit && !page.image && edit("image")}

          {preview || edit ? null : <Comments slug={page.slug} checkins={isDive} pictures={pictures} />}

          {preview ? null : <PageFooter page={page} versions={versions} />}
        </>
      }
    />
  );
}

/* Key facts ------------------------------------------------------------------- */

function DiveFacts({ page, summary, changed }: { page: EntryDetail; summary: EntrySummary | null; changed: Map<string, FieldChange> }) {
  const level = page.level;
  const minLevel = level?.min ? CMAS_LEVELS[level.min] : null;
  const shownLevel = levelValue(level);
  const depth = depthValue(page.depth);
  const access = accessValue(page.access);

  return (
    <dl className={KEY_FACTS_CLASS}>
      <FactCell
        label="Nivå"
        change={changed.get("level")}
        muted={shownLevel.muted}
        detail={
          minLevel ? (
            <>
              {[minLevel.name, minLevel.cmas].filter(Boolean).join(" · ")}. <Link href="/om#nivaer">Om nivåene</Link>
            </>
          ) : undefined
        }
      >
        {shownLevel.value}
      </FactCell>
      <FactCell label="Dybde" change={changed.get("depth")} muted={depth.muted} detail={depth.muted ? undefined : depthDetail(page.depth)}>
        {depth.value}
      </FactCell>
      <FactCell label="Adkomst" change={changed.get("access")} muted={access.muted} detail={accessNote(page.access)}>
        {access.value}
      </FactCell>
      <TravelCells access={page.access} travel={summary?.travel ?? null} />
      <FactCell label="Parkering" muted={!page.parking}>
        {page.parking ? <InlineContent nodes={page.parking} /> : "Ikke oppgitt"}
      </FactCell>
    </dl>
  );
}

function FactSections({ page, groups, lifeChange }: {
  page: EntryDetail;
  groups: Record<FactGroup, Fact[]>;
  lifeChange?: FieldChange;
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-6">
      {(["vessel", "loss", "dive", "rest"] as const).map((group) => (
        <FactTable key={group} title={FACT_GROUP_TITLE(group, page.kind)} rows={groups[group]} />
      ))}
      {page.life.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold text-ink">Liv</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {page.life.map((name) => {
              const mark = lifeChange?.added?.includes(name) ? "ins" : lifeChange?.removed?.includes(name) ? "del" : undefined;
              return (
                <li key={name} className={cn("inline-flex h-7 items-center rounded-full bg-muted px-3 text-sm", mark && `diff-${mark}`)}>
                  {name}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/* Map column ---------------------------------------------------------------- */

function PositionBlock({
  anchor,
  page,
  summary,
  nearby,
  preview,
  past = false,
  moved,
}: {
  anchor?: string;
  page: EntryDetail;
  summary: EntrySummary | null;
  nearby: MapPoint[];
  preview: boolean;
  /** A version from the history: no map. */
  past?: boolean;
  moved?: FieldChange;
}) {
  const lat = page.lat!;
  const lon = page.lon!;
  const gps = page.facts.find((fact) => fact.key === "gps");
  const isDive = page.kind === "dive_site" || page.kind === "wreck";
  const kind = page.kind === "article" ? "dive_site" : page.kind;
  return (
    <section
      id={anchor}
      aria-label="Posisjon"
      className={cn("scroll-mt-[calc(var(--sticky-top)+1rem)]", moved && "diff-cell-ins -m-2 rounded-xl p-2")}
    >
      {anchor && escapedAnchor(anchor) !== anchor && <span id={escapedAnchor(anchor)} className="block scroll-mt-[calc(var(--sticky-top)+1rem)]" />}
      {past ? null : preview ? (
        <div className="grid aspect-[4/3] place-items-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">Kartet vises etter lagring</div>
      ) : (
        <SiteMap point={{ slug: page.slug, title: page.title, kind, level: page.level?.min ?? null, lat, lon }} nearby={nearby} />
      )}
      <div className={cn("flex items-start justify-between gap-3", !past && "mt-3")}>
        <Coordinates lat={lat} lon={lon}>
          <BeforeValue change={moved} />
        </Coordinates>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Link href={`/?sted=${encodeURIComponent(page.slug)}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-ink no-underline hover:bg-muted">
            <MapIcon className="size-3.5" aria-hidden />
            Finn i kart
          </Link>
          <a href={directionsUrl(lat, lon)} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-ink no-underline hover:bg-muted">
            <Navigation className="size-3.5" aria-hidden />
            Google Maps
          </a>
        </div>
      </div>
      {gps ? (
        <p className="mt-2 text-xs text-muted-foreground">
          GPS: <InlineContent nodes={gps.value} />
        </p>
      ) : null}
      {isDive && !preview ? (
        <div className="mt-3 border-t border-border pt-3">
          <TravelFromMe slug={page.slug} shore={Boolean(page.access?.shore)} />
        </div>
      ) : null}
      {preview || !summary?.travel || isDive ? null : (
        <p className="mt-3 text-sm text-muted-foreground">
          <strong className="font-semibold text-ink">{formatDuration(summary.travel.driveMinutes)}</strong> med bil fra {summary.travel.city} sentrum
        </p>
      )}
    </section>
  );
}

/** "Facebook" only when the link really goes there; anything else shows its host, so the label never misleads. */
function linkLabel(href: string) {
  const host = new URL(href).hostname.toLowerCase();
  return host === "facebook.com" || host.endsWith(".facebook.com") || host === "fb.com" ? "Facebook" : host.replace(/^www\./, "");
}

function ContactBlock({ page }: { page: EntryDetail }) {
  const contact = page.contact!;
  const rows = [
    contact.website ? { icon: Globe, href: contact.website, label: contact.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), external: true } : null,
    contact.facebook ? { icon: Globe, href: contact.facebook, label: linkLabel(contact.facebook), external: true } : null,
    contact.phone ? { icon: Phone, href: `tel:${contact.phone.replace(/[^\d+]/g, "")}`, label: contact.phone, external: false } : null,
    contact.email ? { icon: Mail, href: `mailto:${contact.email}`, label: contact.email, external: false } : null,
  ].filter((row) => row !== null);
  const site = clubSiteOfClub(page.slug);
  if (rows.length === 0 && !site && !contact.visitAddress && !contact.postAddress && !contact.orgNumber) return null;
  return (
    <section aria-labelledby="kontakt" className="border-t border-border pt-4">
      <h2 id="kontakt" className="text-sm font-semibold text-ink">
        Kontakt
      </h2>
      <ul className="mt-2 space-y-2 text-sm">
        {site ? (
          <li className="flex items-center gap-2">
            <LayoutPanelTop className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <Link href={clubHref(site, "nb")} className="truncate text-link underline">
              Klubbens egne sider
            </Link>
          </li>
        ) : null}
        {rows.map((row) => (
          <li key={row.href} className="flex items-center gap-2">
            <row.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <a href={row.href} className="truncate text-link underline" {...(row.external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}>
              {row.label}
            </a>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-2 text-sm">
        {contact.visitAddress ? (
          <div>
            <dt className="text-xs text-muted-foreground">Besøksadresse</dt>
            <dd>{contact.visitAddress}</dd>
          </div>
        ) : null}
        {contact.postAddress && contact.postAddress !== contact.visitAddress ? (
          <div>
            <dt className="text-xs text-muted-foreground">Postadresse</dt>
            <dd>{contact.postAddress}</dd>
          </div>
        ) : null}
        {contact.orgNumber ? (
          <div>
            <dt className="text-xs text-muted-foreground">Org.nr.</dt>
            <dd className="tabular">{contact.orgNumber}</dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

function GasAndHours({ page }: { page: EntryDetail }) {
  const gas = page.gas;
  const closed = page.tags.includes("closed");
  const gases = gas
    ? [
        { label: "Luft", value: gas.air },
        { label: "Nitrox", value: gas.nitrox },
        { label: "Trimix", value: gas.trimix },
        { label: "Argon", value: gas.argon },
        { label: "Kontinuerlig blanding", value: gas.continuous },
      ]
    : [];
  const anyGas = gases.some((item) => item.value);
  if (!anyGas && !gas?.notes && page.openingHours.length === 0) return null;
  return (
    <div className={GAS_HOURS_CLASS}>
      {anyGas || gas?.notes ? (
        <section>
          <h2 className="text-sm font-semibold text-ink">{closed ? "Tidligere gassfylling" : "Gassfylling"}</h2>
          {anyGas && <ul className="mt-2 space-y-1.5 text-sm">
            {gases.map((item) => (
              <li key={item.label} className={item.value ? "flex items-center gap-2 font-semibold text-ink" : "flex items-center gap-2 text-muted-foreground"}>
                {item.value ? <Check className="size-4 text-level-1" aria-hidden /> : <X className="size-4" aria-hidden />}
                <span>
                  {item.label}
                  <span className="sr-only">{item.value ? ": ja" : ": nei"}</span>
                </span>
              </li>
            ))}
          </ul>}
          {gas?.notes ? <p className="mt-3 text-sm text-muted-foreground">{gas.notes}</p> : null}
        </section>
      ) : null}
      {page.openingHours.length > 0 ? (
        <section>
          <h2 className="text-sm font-semibold text-ink">{closed ? "Tidligere åpningstider" : "Åpningstider"}</h2>
          <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            {page.openingHours.map((row) => (
              <div key={row.label} className="contents">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="text-foreground tabular">{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}

/* Page footer ------------------------------------------------------------------ */

export function PageFooter({ page, versions }: { page: EntryDetail; versions?: Version[] }) {
  const updated = formatDate(page.updatedAt);
  if (versions && versions.length > 0) {
    return (
      <footer className="border-t border-border pt-4 text-sm">
        <Changelog slug={page.slug} versions={versions} />
      </footer>
    );
  }
  return (
    <footer className="border-t border-border pt-5 text-sm text-muted-foreground">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {updated ? <span>Sist oppdatert {updated}</span> : null}
        <Link href={`/wiki/${encodeURIComponent(page.slug)}/historikk`} className="inline-flex items-center gap-1.5 font-semibold text-link underline underline-offset-2">
          <History className="size-3.5" aria-hidden />
          Historikk
        </Link>
      </p>
    </footer>
  );
}
