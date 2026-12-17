import type { NextRequest } from "next/server";
import { localEdits } from "@/lib/db";
import { currentAccount, type Account } from "@/lib/accounts/session";
import { fail } from "@/lib/guards";

export function canModerate(user: Account | null, headers: Pick<Headers, "get">) {
  if (user) return user.admin;
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL || !localEdits) return false;
  const host = headers.get("host") ?? "";
  const forwarded = headers.get("x-forwarded-host");
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) && (!forwarded || forwarded === host);
}

export async function moderatorRefusal(request: NextRequest) {
  const user = await currentAccount(request);
  return canModerate(user, request.headers) ? null : fail(user ? 403 : 401, "Krever administratortilgang.");
}
