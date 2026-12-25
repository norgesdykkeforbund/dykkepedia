import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hash, secret, localMode, localModerator } from "./session";

export const localLifetime = 8 * 3600;

function localRequest(request: NextRequest) {
  if (!localMode()) return false;
  const host = request.headers.get("host") ?? "";
  const forwarded = request.headers.get("x-forwarded-host");
  const address = request.headers.get("x-forwarded-for");
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) && (!forwarded || forwarded === host) &&
    (!address || ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address));
}

export async function localLoginAvailable(request: NextRequest) {
  if (!localRequest(request)) return false;
  const result = await (await db()).execute({ sql: "select 1 from accounts where id <> ? limit 1", args: [localModerator] });
  return !result.rows.length;
}

// Only the fixed development identity can be reused. Never promote an existing account.
export async function localLogin(request: NextRequest) {
  if (!localRequest(request)) return null;
  const token = secret();
  const now = Date.now();
  const client = await db();
  const [, , issued] = await client.batch([
    { sql: `insert into accounts(id,name,name_key,role,created)
        select ?, 'Lokal moderator','lokal moderator','admin',? where not exists (select 1 from accounts)`,
      args: [localModerator, now] },
    { sql: `insert or ignore into credentials(id,account,public_key,counter,created)
        select ?,id,'local-only',0,? from accounts where id=? and role='admin'`,
      args: [localModerator, now, localModerator] },
    { sql: `insert into sessions(digest,account,credential,created,expires)
        select ?,a.id,c.id,?,? from accounts a join credentials c on c.account=a.id
        where a.id=? and c.id=? and c.public_key='local-only' and c.revoked is null and a.role='admin'
        and not exists (select 1 from accounts where id<>a.id)`,
      args: [hash(token), now, now + localLifetime * 1000, localModerator, localModerator] },
  ], "write");
  return issued.rowsAffected === 1 ? token : null;
}
