/**
 * Run the reviewed legacy-export.sql on the read-only MediaWiki server.
 * Pipe its private output over SSH to this operator process on the new host.
 * Use --check first, then --out /absolute/new/path.json in a private directory
 * outside the site. Never put the key, file or input in a repository or log.
 */
import { createHmac, randomBytes } from "node:crypto";
import { chmodSync, linkSync, unlinkSync, writeFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { personFromWiki } from "../wiki/lib/people";
import { accountName, nameKey } from "../../lib/accounts/names";

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
function decode(hex: string) {
  if (!/^(?:[A-F0-9]{2}){1,255}$/.test(hex)) throw Error("Invalid field");
  return utf8.decode(Buffer.from(hex, "hex"));
}

async function readRows() {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 8 * 1024 * 1024) throw Error("Oversized export");
    chunks.push(chunk);
  }
  const input = utf8.decode(Buffer.concat(chunks));
  if (!input.endsWith("\n")) throw Error("Empty or incomplete export");
  const lines = input.slice(0, -1).split("\n");
  const ids = new Set<number>();
  return lines.map(line => {
    const fields = line.split("\t");
    if (fields.length !== 5 || fields[0] !== String(lines.length)) throw Error("Incomplete export");
    const id = Number(fields[1]);
    if (!Number.isSafeInteger(id) || id <= 0 || String(id) !== fields[1] || ids.has(id) ||
        !["0", "1"].includes(fields[4])) throw Error("Invalid account");
    ids.add(id);
    return { id, name: decode(fields[2]), email: decode(fields[3]).trim().toLowerCase(), confirmed: fields[4] === "1" };
  });
}

// An ambiguous match must never pick one of several accounts by row order.
function duplicates(values: string[]) {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) repeated.add(value);
    seen.add(value);
  }
  return repeated;
}

function publish(file: string, json: string) {
  const temp = file + "." + randomBytes(16).toString("hex");
  writeFileSync(temp, json, { flag: "wx", mode: 0o600 });
  try {
    chmodSync(temp, 0o600);
    linkSync(temp, file); // Atomic and refuses to replace an existing file.
  } finally {
    unlinkSync(temp);
  }
}

async function main() {
  const [mode, file, ...rest] = process.argv.slice(2);
  if (rest.length || !(mode === "--check" && !file || mode === "--out" && file && isAbsolute(file))) {
    throw Error("Expected --check or --out /absolute/path");
  }
  const rows = await readRows();
  const ambiguous = duplicates(rows.map(row => nameKey(row.name)));
  // A mailbox can be shared. Every claim also requires proof of the specific MediaWiki account.
  const key = randomBytes(32);
  const users = [];
  let invalid = 0;
  for (const { id, name, email, confirmed } of rows) {
    if (ambiguous.has(nameKey(name))) continue;
    if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) ||
        !accountName(name, true) || !personFromWiki(name) || /\p{C}/u.test(name)) {
      invalid++;
      continue;
    }
    users.push({ id, name, confirmed, digest: createHmac("sha256", key).update(email).digest("hex") });
  }
  console.log(JSON.stringify({ rows: rows.length, eligible: users.length, confirmed: users.filter(user => user.confirmed).length, invalid, ambiguous: rows.length - users.length - invalid }));
  if (mode === "--out") {
    if (!users.length) throw Error("No eligible users");
    publish(file, JSON.stringify({ key: key.toString("hex"), users }));
  }
}

main().catch(() => {
  console.error("Legacy import failed. Check the export stream and use --check or --out /absolute/unused/path.json.");
  process.exitCode = 1;
});
