// Run on the new host with the private directory as input. Read public
// revision metadata only, from the frozen MediaWiki instance.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function activeIds(rows) {
  const stats = new Map();
  for (const { userid, timestamp, ns, revid } of rows) {
    if (!Number.isSafeInteger(userid) || userid <= 0 || ![0, 6].includes(ns) ||
        !Number.isSafeInteger(revid) || revid <= 0 || revid > 6514 ||
        !(timestamp >= "2024-01-01T00:00:00Z" && timestamp <= "2026-12-22T16:15:28Z")) continue;
    const stat = stats.get(userid) ?? { edits: new Set(), days: new Set() };
    stat.edits.add(revid);
    stat.days.add(timestamp.slice(0, 10));
    stats.set(userid, stat);
  }
  return [...stats].filter(([, s]) => s.edits.size >= 5 && s.days.size >= 2).map(([id]) => id);
}

async function frozenRevisions() {
  const rows = [];
  const url = new URL("https://dykkepedia.com/mediawiki/api.php");
  const params = { action: "query", format: "json", formatversion: "2", list: "allrevisions",
    meta: "siteinfo", siprop: "general", arvprop: "ids|userid|timestamp", arvlimit: "500",
    arvend: "2024-01-01T00:00:00Z" };
  for (let page = 0; page < 25; page++) {
    url.search = new URLSearchParams(params);
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw Error("Archive unavailable");
    const data = await res.json();
    if (!data.query?.general?.readonly || data.warnings) throw Error("Check archive freeze");
    for (const entry of data.query.allrevisions) {
      for (const rev of entry.revisions) rows.push({ ...rev, ns: entry.ns });
    }
    if (!data.continue) {
      if (Math.max(...rows.map(r => r.revid)) !== 6514) throw Error("Unexpected freeze revision");
      return rows;
    }
    Object.assign(params, data.continue);
  }
  throw Error("Incomplete archive query");
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , source, destination] = process.argv;
  const data = JSON.parse(readFileSync(source, "utf8"));
  const active = new Set(activeIds(await frozenRevisions()));
  // Include only operator-reviewed IDs already bound to a surviving mailbox.
  for (const id of data.reviewedContributorIds ?? []) active.add(id);
  data.activeIds = data.users.filter(user => active.has(user.id) &&
    !data.sysops.includes(user.id) && !data.adminDigests.includes(user.digest) &&
    data.users.filter(other => other.digest === user.digest).length === 1).map(user => user.id);
  console.log({ active: active.size, eligible: data.activeIds.length });
  if (destination !== "--check") writeFileSync(destination, JSON.stringify(data), { flag: "wx", mode: 0o600 });
}
