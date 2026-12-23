import { db } from "../../lib/db";
import { operatorArguments } from "./operator";

const [id, role, extra] = operatorArguments();
if (extra !== undefined || !/^[a-f0-9-]{36}$/.test(id ?? "") || !["admin", "member"].includes(role)) {
  throw new Error("Usage: bun scripts/accounts/role.ts [--remote] <account UUID> admin|member");
}
const client = await db();
const [result] = await client.batch(
  [
    { sql: "update accounts set role=?, digest_frequency=null, digest_since=null, generation=generation+1 where id=? and role<>? returning name", args: [role, id, role] },
    { sql: "update sessions set expires=0 where account=? and changes()>0", args: [id] },
  ],
  "write"
);
if (!result.rows.length) throw new Error("Unknown account or role already set.");
console.log(result.rows[0].name, role, "— sign in again");
