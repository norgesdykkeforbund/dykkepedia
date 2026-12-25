/**
 * Rate limits and capacity protection for the public read surfaces
 * (app/api/v1/*, app/mcp, the WebMCP search endpoint app/api/sok). All state
 * is per server process, in memory and short-lived; nothing here is written
 * to public data dumps.
 *
 * Identification (User-Agent, MCP clientInfo) is spoofable and only selects
 * a tier: descriptive clients get the normal quota, missing or generic ones
 * the stricter quota. The counters are keyed by address and endpoint group,
 * so switching the User-Agent does not reset a quota. Limits are
 * configurable through the environment and read per call.
 */
import type { ClientIdentity } from "./identify";

function envInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export type LimitGroup = "default" | "conditions" | "mcp" | "export";

/** Requests per minute for one address, by group and identity tier. */
export function limitFor(group: LimitGroup, identity: ClientIdentity): number {
  const descriptive = identity.class === "descriptive";
  switch (group) {
    case "conditions":
      // Each uncached conditions request fans out to MET, Kartverket and Open-Meteo.
      return descriptive ? envInt("PUBLIC_API_CONDITIONS_RPM_IDENTIFIED", 20) : envInt("PUBLIC_API_CONDITIONS_RPM_ANONYMOUS", 10);
    case "mcp":
      return descriptive ? envInt("PUBLIC_API_MCP_RPM_IDENTIFIED", 120) : envInt("PUBLIC_API_MCP_RPM_ANONYMOUS", 60);
    case "export":
      // The bulk export is one large answer; download it once and keep it.
      return descriptive ? envInt("PUBLIC_API_EXPORT_RPM_IDENTIFIED", 60) : envInt("PUBLIC_API_EXPORT_RPM_ANONYMOUS", 20);
    default:
      return descriptive ? envInt("PUBLIC_API_RPM_IDENTIFIED", 120) : envInt("PUBLIC_API_RPM_ANONYMOUS", 30);
  }
}

/**
 * The WebMCP search endpoint: browsers cannot set a User-Agent from script,
 * so this quota is IP-based only. The default leaves ample room for the
 * header search (which debounces its requests) while bounding a scripted
 * agent to five searches per second and address.
 */
export function sokLimit(): number {
  return envInt("PUBLIC_API_SOK_RPM", 300);
}

/**
 * The conditions panel on place pages (app/api/conditions/[slug]): browser
 * traffic that cannot set a User-Agent from script, so this quota is
 * IP-based only and sized for reading — one fetch per page view, and the
 * browser caches each answer for fifteen minutes. The strict tiered quota
 * for agents lives on /api/v1/conditions/{slug}; this limit bounds the
 * panel route's fan-out to the external weather and tide sources.
 */
export function conditionsPanelLimit(): number {
  return envInt("PUBLIC_API_CONDITIONS_PANEL_RPM", 120);
}

export const RATE_WINDOW_MS = 60_000;

const windows = new Map<string, number[]>();

export type RateResult = { limited: boolean; retryAfterSeconds: number };

/** Sliding-window quota for one key. Records the hit when under the limit. */
export function checkRate(key: string, max: number, windowMs: number = RATE_WINDOW_MS): RateResult {
  const now = Date.now();
  const times = (windows.get(key) ?? []).filter((time) => now - time < windowMs);
  if (times.length >= max) {
    return { limited: true, retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now - times[0]!)) / 1000)) };
  }
  times.push(now);
  windows.set(key, times);
  if (windows.size > 4096) {
    for (const [other, hits] of windows) if (hits.every((time) => now - time >= windowMs)) windows.delete(other);
  }
  return { limited: false, retryAfterSeconds: 0 };
}

/* Global concurrency: a hard cap on in-flight public requests, with no queue. */

export class CapacityError extends Error {
  readonly retryAfterSeconds = 5;
  constructor() {
    super("Global capacity reached");
  }
}

export function maxConcurrency(): number {
  return envInt("PUBLIC_API_CONCURRENCY", 16);
}

let active = 0;

export function activeRequests(): number {
  return active;
}

export async function withCapacity<T>(task: () => Promise<T>): Promise<T> {
  if (active >= maxConcurrency()) throw new CapacityError();
  active++;
  try {
    return await task();
  } finally {
    active--;
  }
}

/* Short-lived rejection telemetry, in memory only. Never routed or dumped. */

const TELEMETRY_TTL_MS = 10 * 60 * 1000;
const rejections = new Map<string, { count: number; last: number }>();

export function recordRejection(kind: string, identity: ClientIdentity) {
  const now = Date.now();
  if (rejections.size > 1024) {
    for (const [key, entry] of rejections) if (now - entry.last > TELEMETRY_TTL_MS) rejections.delete(key);
  }
  const key = `${kind}:${identity.class}:${identity.label}`;
  rejections.set(key, { count: (rejections.get(key)?.count ?? 0) + 1, last: now });
}

/** Recent rejections for operations and tests; expires after ten minutes. Not exposed publicly. */
export function rejectionTelemetry(): Array<{ kind: string; class: string; label: string; count: number; last: number }> {
  const now = Date.now();
  return [...rejections.entries()]
    .filter(([, entry]) => now - entry.last <= TELEMETRY_TTL_MS)
    .map(([key, entry]) => {
      const [kind, klass, ...rest] = key.split(":");
      return { kind: kind!, class: klass!, label: rest.join(":"), ...entry };
    });
}

/** Test hook: clear all limiter state. */
export function resetPublicApiState() {
  windows.clear();
  rejections.clear();
  active = 0;
}
