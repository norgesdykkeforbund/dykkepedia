// Installed beside Next's server.js in the standalone archive. Only the
// reverse proxy on this machine should be able to reach the application.
import { readFileSync, realpathSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = realpathSync(fileURLToPath(new URL(".", import.meta.url)));
const env = process.env;
if (!env.DYKKEPEDIA_ORIGIN?.startsWith("https://") || new URL(env.DYKKEPEDIA_ORIGIN).origin !== env.DYKKEPEDIA_ORIGIN) {
  throw Error("Set DYKKEPEDIA_ORIGIN to the HTTPS origin without a trailing slash.");
}
const accounts = readFileSync(root + "/accounts-enabled", "utf8").trim();
if (!["true", "false"].includes(accounts)) throw Error("Invalid account build setting.");
env.NEXT_PUBLIC_ACCOUNTS_ENABLED = accounts;
if (accounts === "true") {
  if (env.ACCOUNT_ORIGIN !== env.DYKKEPEDIA_ORIGIN) throw Error("ACCOUNT_ORIGIN must match DYKKEPEDIA_ORIGIN.");
  const smtp = env.ACCOUNT_SMTP_URL?.startsWith("smtps://") && URL.canParse(env.ACCOUNT_SMTP_URL);
  if (!env.ACCOUNT_MAIL_FROM || (!env.ACCOUNT_RESEND_KEY && !smtp)) {
    throw Error("Configure recovery mail before enabling accounts.");
  }
} else if (!env.MODERATION_TOKEN || env.MODERATION_TOKEN.length < 16) {
  throw Error("Configure MODERATION_TOKEN before serving.");
}

function database(url, token, name) {
  if (url?.startsWith("libsql://") && token) return null;
  if (!url?.startsWith("file:/")) throw Error("Configure " + name + " with an authenticated Turso URL or an absolute SQLite file.");
  const path = realpathSync(fileURLToPath(url));
  if (path.startsWith(root + "/") || !statSync(path).isFile()) throw Error(name + " must be a persistent file outside the release.");
  return path;
}

const media = database(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN, "TURSO_DATABASE_URL");
if (media || env.EDITS_DATABASE_URL !== undefined) {
  const edits = database(env.EDITS_DATABASE_URL, env.EDITS_AUTH_TOKEN, "EDITS_DATABASE_URL");
  if (media && media === edits) throw Error("Keep private contributions separate from the public media download.");
}

process.env.HOSTNAME = "127.0.0.1";
await import("./server.js");
