import type { Access, DepthRange } from "@/lib/content/types";

const nf = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 1 });

export function formatNumber(value: number, digits = 1) {
  return new Intl.NumberFormat("nb-NO", { maximumFractionDigits: digits }).format(value);
}

export function formatDepth(depth: Pick<DepthRange, "min" | "max" | "open"> | null | undefined): string | null {
  if (!depth) return null;
  const plus = depth.open ? "+" : "";
  if (depth.min !== null && depth.max !== null && depth.min !== depth.max) return `${nf.format(depth.min)}–${nf.format(depth.max)}${plus} m`;
  if (depth.max !== null) return `${nf.format(depth.max)}${plus} m`;
  return depth.open ? "Dypt" : null;
}

export function formatAccess(access: Pick<Access, "shore" | "boat"> | null | undefined): string | null {
  if (!access) return null;
  if (access.shore && access.boat) return "Land eller båt";
  if (access.shore) return "Fra land";
  if (access.boat) return "Båt nødvendig";
  return null;
}

// The source fields also held prose. Suppress a repeated label or ordinary
// number, but retain qualifications, restrictions and multiple ranges.
export function accessNote(access: Access | null) {
  const raw = access?.raw?.trim();
  if (!raw || !formatAccess(access)) return undefined;
  return /^(?:(?:(?:fra|med|via) )?båt(?:dykk)?|tilkomst med båt|båt (?:er )?nødvendig|må ha båt|trenger båt|(?:fra )?land|(?:fra )?land\s*(?:\/|eller|og)\s*båt)\.?$/iu.test(raw) ? undefined : raw;
}

export function depthNote(depth: DepthRange | null) {
  const raw = depth?.raw?.trim();
  if (!raw || !formatDepth(depth)) return undefined;
  return /^\d+(?:[.,]\d+)?\s*(?:m(?:eter|sv)?)?\s*(?:(?:[-–—]|til)\s*\d+(?:[.,]\d+)?\s*)?\+*\s*(?:m(?:eter|sv)?)?\+*\.?$/iu.test(raw) ? undefined : raw;
}

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });

export function formatDate(iso: string | null | undefined) {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : dateFormat.format(date);
}

/** What to call a path on this site: a wiki page by its name, the front page "Kartet", anything else by its path. */
export function formatPagePath(path: string): string {
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    // Keep it as given.
  }
  if (decoded === "/") return "Kartet";
  const wiki = /^\/wiki\/([^/?#]+)$/.exec(decoded);
  return wiki ? wiki[1].replaceAll("_", " ") : decoded;
}

const calendarDate = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * A camera's local time ("2024-03-12T10:42:00") as recorded, never shifted
 * to another zone: "12. mars 2024 kl. 10.42". A date alone gives the date.
 */
export function formatLocalDateTime(local: string | null | undefined) {
  const match = local?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const date = calendarDate.format(new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))));
  return hour === undefined ? date : `${date} kl. ${hour}.${minute}`;
}
