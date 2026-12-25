import { canonicalOrigin, DYKKEPEDIA_ORIGIN } from "@/lib/club-sites";

export { canonicalOrigin };

/** A preview build must stay closed even if it inherits production settings. */
export function canIndex(host: string | null) {
  return process.env.DYKKEPEDIA_INDEXING === "true" &&
    DYKKEPEDIA_ORIGIN === canonicalOrigin &&
    (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === "production") &&
    host?.toLowerCase() === new URL(canonicalOrigin).host;
}
