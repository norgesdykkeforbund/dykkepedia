import { execFile } from "node:child_process";
import { join } from "node:path";
import { publicCatalog, spec } from "@/lib/public-api/catalog";

export class QueryError extends Error {}

let active = 0;
export async function runCode(tool: "search" | "execute", code: string) {
  if (active >= 2) throw new QueryError("Tjenesten er opptatt. Prøv igjen senere.");
  active++;
  try {
    const data = tool === "search" ? JSON.stringify(spec) : await publicCatalog();
    const runner = join(process.cwd(), "lib/mcp/guest.mjs");
    return await new Promise<string>((resolve, reject) => {
      const child = execFile(process.execPath, [
        "--permission", "--allow-fs-read=" + runner, "--allow-fs-read=" + join(process.cwd(), "node_modules"),
        "--max-old-space-size=96", runner,
      ], { env: { NODE_ENV: "production" }, encoding: "utf8", timeout: 3000, killSignal: "SIGKILL", maxBuffer: 32768 }, (err, stdout) => {
        if (err || !stdout) return reject(new QueryError(err?.code === 2
          ? "Svaret er for stort. Velg færre felt eller treff."
          : "Spørringen mislyktes. Sjekk koden og returner et lite JSON-resultat innen tidsgrensen."));
        try { JSON.parse(stdout); } catch { return reject(new QueryError("Returner et gyldig JSON-resultat.")); }
        resolve(stdout);
      });
      child.stdin?.on("error", () => { /* An early exit is handled by the callback. */ });
      child.stdin?.end(JSON.stringify({ tool, code, data }));
    });
  } finally {
    active--;
  }
}
