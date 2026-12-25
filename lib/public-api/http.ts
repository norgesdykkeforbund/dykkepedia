/**
 * The pipeline every public GET endpoint runs: identify the client, check its
 * quota, check global capacity, then run the handler. Quota and capacity
 * failures answer 429 and 503 with Retry-After; there is no queue. Plain
 * Request/Response types keep the pipeline testable without Next server
 * imports.
 */
import type { PageKind } from "@/lib/content/types";
import { identifyUserAgent, type ClientIdentity } from "./identify";
import { CapacityError, checkRate, limitFor, recordRejection, withCapacity, type LimitGroup } from "./limits";

export type PublicContext = { identity: ClientIdentity; address: string };

export function addressOf(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export function json(data: unknown, init: { status?: number; headers?: Record<string, string> } = {}): Response {
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json; charset=utf-8", ...init.headers },
  });
}

export function publicError(status: number, error: string, retryAfterSeconds?: number): Response {
  return json({ error }, {
    status,
    headers: retryAfterSeconds !== undefined ? { "retry-after": String(retryAfterSeconds) } : {},
  });
}

export type PublicGetOptions = {
  /**
   * Override the quota key prefix and limit. For browser-facing routes whose
   * visitors cannot set a User-Agent from script (the conditions panel):
   * they get a flat IP-based limit sized for reading, while the tiered
   * quotas live on the documented agent surfaces.
   */
  rate?: { prefix: string; limit: number };
};

export async function handlePublicGet(
  request: Request,
  group: LimitGroup,
  handler: (context: PublicContext) => Promise<Response>,
  options: PublicGetOptions = {},
): Promise<Response> {
  const address = addressOf(request);
  const identity = identifyUserAgent(request.headers.get("user-agent"));
  const kind = options.rate?.prefix ?? group;
  const rate = checkRate(`${kind}:${address}`, options.rate?.limit ?? limitFor(group, identity));
  if (rate.limited) {
    recordRejection(kind, identity);
    return publicError(429, "For mange forespørsler. Prøv igjen senere.", rate.retryAfterSeconds);
  }
  try {
    return await withCapacity(() => handler({ identity, address }));
  } catch (error) {
    if (error instanceof CapacityError) {
      recordRejection("capacity", identity);
      return publicError(503, "Tjenesten har full kapasitet for øyeblikket. Prøv igjen senere.", error.retryAfterSeconds);
    }
    throw error;
  }
}

/* Shared query-parameter parsing for the /api/v1/* routes. */

export type Parsed<T> = { value: T } | { error: string };

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

export function paginationOf(searchParams: URLSearchParams): Parsed<{ limit: number; offset: number }> {
  const rawLimit = searchParams.get("limit");
  const rawOffset = searchParams.get("offset");
  const limit = rawLimit === null ? DEFAULT_PAGE_SIZE : Number(rawLimit);
  const offset = rawOffset === null ? 0 : Number(rawOffset);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    return { error: `limit må være et heltall mellom 1 og ${MAX_PAGE_SIZE}.` };
  }
  if (!Number.isInteger(offset) || offset < 0 || offset > 100_000) {
    return { error: "offset må være et heltall mellom 0 og 100000." };
  }
  return { value: { limit, offset } };
}

const KINDS: readonly PageKind[] = ["wreck", "dive_site", "club", "shop", "article"];

export function kindOf(searchParams: URLSearchParams): Parsed<PageKind | null> {
  const raw = searchParams.get("kind");
  if (raw === null) return { value: null };
  return (KINDS as readonly string[]).includes(raw)
    ? { value: raw as PageKind }
    : { error: "kind må være wreck, dive_site, club, shop eller article." };
}

/** Decode a path segment once, keeping it as is when it is not valid percent-encoding. */
export function decodeSlug(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
