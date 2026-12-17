import { accountsEnabled } from "@/lib/accounts/enabled";
import type { NextRequest } from "next/server";
import { localEdits } from "@/lib/db";
import { currentAccount, type Account } from "@/lib/accounts/session";
import { timingSafeEqual } from "node:crypto";
import { clientAddress, fail, rateLimited, recentHits } from "@/lib/guards";

export function canModerate(user: Account | null, headers: Pick<Headers, "get">) {
  if (user) return user.admin;
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL || !localEdits) return false;
  const host = headers.get("host") ?? "";
  const forwarded = headers.get("x-forwarded-host");
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) && (!forwarded || forwarded === host);
}

export async function moderatorRefusal(request: NextRequest) {
  if (!accountsEnabled) return legacyRefusal(request);
  const user = await currentAccount(request);
  return canModerate(user, request.headers) ? null : fail(user ? 403 : 401, "Krever administratortilgang.");
}

// Existing production access until admin accounts are enabled.
const WRONG_KEY_LIMIT = 10;
const WRONG_KEY_WINDOW = 10 * 60 * 1000;

/** Null when the request carries the owner's key, else the response to send. */
function legacyRefusal(request: NextRequest) {
  const token = process.env.MODERATION_TOKEN;
  if (!token || token.length < 16) return fail(503, "Moderering er ikke satt opp.");
  const address = clientAddress(request);
  if (recentHits("moderation-wrong-key", address, WRONG_KEY_WINDOW) >= WRONG_KEY_LIMIT) return fail(429, "For mange feil forsøk. Vent litt.");
  const given = Buffer.from(request.headers.get("x-moderation-token") ?? "");
  const wanted = Buffer.from(token);
  if (given.length === wanted.length && timingSafeEqual(given, wanted)) return null;
  rateLimited("moderation-wrong-key", address, WRONG_KEY_LIMIT, WRONG_KEY_WINDOW);
  return fail(401, "Feil nøkkel.");
}
