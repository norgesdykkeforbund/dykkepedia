import { accountsEnabled } from "../../lib/accounts/enabled";

/** No implicit production connection, even if a shell has Turso credentials. */
export function operatorArguments() {
  const [option, ...rest] = process.argv.slice(2);
  if (!accountsEnabled) throw new Error("Account support is disabled.");
  if (option === "--remote") {
    if (!process.env.EDITS_DATABASE_URL?.startsWith("libsql://") || !process.env.EDITS_AUTH_TOKEN) {
      throw new Error("Set EDITS_DATABASE_URL and EDITS_AUTH_TOKEN for the intended remote edits database.");
    }
    return rest;
  }
  if (!process.env.EDITS_DATABASE_URL?.startsWith("file:")) {
    throw new Error("Set EDITS_DATABASE_URL=file:<local database> or explicitly select --remote.");
  }
  return process.argv.slice(2);
}
