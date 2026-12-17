import type { NextRequest } from "next/server";
import { currentAccount } from "@/lib/accounts/session";
import { fail } from "@/lib/guards";

export async function moderatorRefusal(request: NextRequest) {
  const user = await currentAccount(request);
  return user?.admin ? null : fail(user ? 403 : 401, "Krever administratortilgang.");
}
