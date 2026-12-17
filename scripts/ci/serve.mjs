// Installed beside Next's server.js in the standalone archive. Only the
// reverse proxy on this machine should be able to reach the application.
import { realpathSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = realpathSync(fileURLToPath(new URL(".", import.meta.url)));
const env = process.env;
if (!env.DYKKEPEDIA_ORIGIN?.startsWith("https://") || new URL(env.DYKKEPEDIA_ORIGIN).origin !== env.DYKKEPEDIA_ORIGIN) {
  throw Error("Set DYKKEPEDIA_ORIGIN to the HTTPS origin without a trailing slash.");
}
if (!env.MODERATION_TOKEN || env.MODERATION_TOKEN.length < 16) throw Error("Configure MODERATION_TOKEN before serving.");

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
