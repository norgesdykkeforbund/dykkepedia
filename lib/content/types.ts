import type { CmasLevel } from "@/lib/cmas";
import type { Block, Inline } from "@/lib/doc/model";

export type EntryKind = "dive_site" | "wreck" | "club" | "shop";
export type PageKind = EntryKind | "article";

/**
 * A page's main picture: from the archive (`src`, its stored path), or
 * uploaded into the page (`upload`, a page picture, lib/page-pictures.ts;
 * `credit` is its photographer). The upload has no `src`, so code that
 * shows one must go through `imageSource` (lib/media-url.ts).
 */
export type ImageInfo = ArchiveImageInfo | UploadImageInfo;
export type ArchiveImageInfo = { src: string; width: number; height: number; alt: string };
export type UploadImageInfo = { upload: number; credit: string; width: number; height: number; alt: string };

export type LevelInfo = {
  /** Every level the page is graded for, lowest first. */
  levels: CmasLevel[];
  /** Lowest level, i.e. the minimum certification for the easiest part. */
  min: CmasLevel | null;
  /** The infobox value as written. */
  raw: string | null;
  /** The infobox and the level categories disagree. */
  conflict: boolean;
};

export type DepthRange = {
  min: number | null;
  max: number | null;
  /** Deeper than `max` is possible ("30+", "så dypt man vil"). */
  open: boolean;
  raw: string;
};

export type Access = {
  shore: boolean;
  boat: boolean;
  raw: string;
};

export type GasInfo = {
  air: boolean;
  nitrox: boolean;
  trimix: boolean;
  argon: boolean;
  /** Continuous blending / membrane system. */
  continuous: boolean;
  notes: string | null;
};

export type Contact = {
  website: string | null;
  facebook: string | null;
  phone: string | null;
  email: string | null;
  visitAddress: string | null;
  postAddress: string | null;
  orgNumber: string | null;
};

export type Fact = { key: string; label: string; value: Inline[] };

/**
 * Flags derived from categories and infobox fields. Values are stable
 * identifiers; labels live in `lib/labels.ts`.
 */
export type Tag =
  | "gas"
  | "nitrox"
  | "trimix_gas"
  | "lodging"
  | "boat_ramp"
  | "freshwater"
  | "altitude"
  | "current"
  | "cave"
  | "diving_banned"
  | "not_found"
  | "not_diveable"
  | "closed"
  | "abroad"
  | "kids"
  | "webcam"
  | "webshop";

export type Region = {
  county: string | null;
  municipality: string | null;
  /** How the region was determined. */
  source: "geonorge" | "category" | "nearby" | null;
};

export type Travel = {
  /** City the drive time is measured from. */
  city: string;
  driveMinutes: number;
  driveKm: number;
  /** Straight-line metres from the site position to the nearest drivable road. */
  roadDistance: number;
};

/** One map/list entry: a dive site, wreck, club or shop. */
export type EntrySummary = {
  slug: string;
  title: string;
  kind: EntryKind;
  lat: number | null;
  lon: number | null;
  image: ImageInfo | null;
  excerpt: string | null;
  level: Pick<LevelInfo, "levels" | "min"> | null;
  depth: Pick<DepthRange, "min" | "max" | "open"> | null;
  access: Pick<Access, "shore" | "boat"> | null;
  tags: Tag[];
  categories: string[];
  updatedAt: string | null;
  /**
   * From content/enrichment.json at load time; for a place created or moved
   * on the site, looked up when it was saved (`lib/place-facts.ts`).
   */
  region: Region;
  travel: Travel | null;
  /**
   * Saved on the site: drive time was looked up for this position, so a null
   * `travel` means no route or no road within reach. Missing when the lookup
   * failed or was never made; the next save tries again.
   */
  travelChecked?: boolean;
};

export type WreckFacts = {
  vesselType: string | null;
  built: number | null;
  sunk: string | null;
  sunkYear: number | null;
  lengthM: number | null;
  beamM: number | null;
  draughtM: number | null;
  tonnage: string | null;
};

export type EntryDetail = {
  freeBody?: boolean;
  slug: string;
  title: string;
  kind: PageKind;
  infoboxType: string | null;
  image: ImageInfo | null;
  imageCaption: Inline[] | null;
  level: LevelInfo | null;
  depth: DepthRange | null;
  access: Access | null;
  parking: Inline[] | null;
  notes: Inline[] | null;
  life: string[];
  wreck: WreckFacts | null;
  gas: GasInfo | null;
  contact: Contact | null;
  openingHours: Array<{ label: string; value: string }>;
  facts: Fact[];
  blocks: Block[];
  categories: string[];
  tags: Tag[];
  lat: number | null;
  lon: number | null;
  updatedAt: string | null;
  excerpt: string | null;
};

export type ArticleSummary = {
  slug: string;
  title: string;
  excerpt: string | null;
  theme: string;
  categories: string[];
  updatedAt: string | null;
  image: ImageInfo | null;
};

/** A discussion page, for its tab on /oversikt. */
export type DiscussionSummary = {
  slug: string;
  /** The page discussed, as the discussion names it. */
  title: string;
  excerpt: string | null;
  updatedAt: string | null;
  /** What the discussed page is; null when it is not one of the imported pages. */
  about: PageKind | null;
};

export type Enrichment = {
  /** Coordinates the enrichment was computed for; stale entries are recomputed. */
  lat: number | null;
  lon: number | null;
  region: Region;
  travel: Travel | null;
};
