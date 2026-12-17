/**
 * Guards for the routes anyone can write through (page saves, votes,
 * comments). These only stop accidents and the crudest abuse: requests from other sites, oversized bodies, a honeypot
 * field and a per-address rate limit. The limit lives in the server
 * process, so several instances each keep their own.
 */
import { NextResponse, type NextRequest } from "next/server";

export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status });

/** Null when the request comes from this site, else the response to send. */
export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || !URL.canParse(origin) || new URL(origin).host !== host) return fail(403, "Endringer må sendes fra nettstedet.");
  return null;
}

export function clientAddress(request: NextRequest) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

const windows = new Map<string, Map<string, number[]>>();

/** True when `address` has used up `max` actions of this kind in the last `windowMs`. */
export function rateLimited(kind: string, address: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = windows.get(kind) ?? new Map<string, number[]>();
  windows.set(kind, recent);
  // Each action has one window. Keep its addresses in last-hit order so a
  // long-running server can discard expired entries without a full scan.
  for (const [key, hits] of recent) {
    if (now - hits[hits.length - 1] < windowMs) break;
    recent.delete(key);
  }
  const times = (recent.get(address) ?? []).filter((time) => now - time < windowMs);
  if (times.length >= max) return true;
  times.push(now);
  recent.delete(address);
  recent.set(address, times);
  return false;
}

/** How many hits `address` has had of `kind` within the window, without adding one. */
export function recentHits(kind: string, address: string, windowMs: number) {
  const now = Date.now();
  return (windows.get(kind)?.get(address) ?? []).filter((time) => now - time < windowMs).length;
}

/** Parse a JSON body no larger than `maxBytes`; null when it is too large or not JSON. */
export async function readJson<T>(request: NextRequest, maxBytes: number): Promise<T | null> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return null;
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/* The visitor id: a random value in a cookie, to count one vote per browser and to let a writer delete their own comment. */

export const VISITOR_COOKIE = "dk_visitor";

export function visitorId(request: NextRequest): string | null {
  const value = request.cookies.get(VISITOR_COOKIE)?.value;
  return value && /^[0-9a-f-]{36}$/.test(value) ? value : null;
}

/** The visitor id, creating one (set on `response` by `rememberVisitor`) when missing. */
export function ensureVisitor(request: NextRequest): { id: string; isNew: boolean } {
  const existing = visitorId(request);
  return existing ? { id: existing, isNew: false } : { id: crypto.randomUUID(), isNew: true };
}

export function rememberVisitor(response: NextResponse, visitor: { id: string; isNew: boolean }) {
  if (visitor.isNew) {
    response.cookies.set(VISITOR_COOKIE, visitor.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 365 * 2,
      path: "/",
    });
  }
  return response;
}
