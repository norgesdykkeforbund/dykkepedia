import { accountsEnabled } from "@/lib/accounts/enabled";

export const KEY = "dk_moderation";

export function legacyHeaders(): Record<string, string> {
  return accountsEnabled ? {} : { "x-moderation-token": sessionStorage.getItem(KEY) ?? "" };
}
