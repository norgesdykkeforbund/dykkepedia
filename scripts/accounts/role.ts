import { db } from "../../lib/db";

const [id, role] = process.argv.slice(2);
if (!process.env.EDITS_DATABASE_URL?.startsWith("file:") || !/^[a-f0-9-]{36}$/.test(id ?? "") || !["admin", "member"].includes(role)) {
  throw new Error("Usage: EDITS_DATABASE_URL=file:<local database> bun scripts/accounts/role.ts <account UUID> admin|member");
}
const client = await db();
const [result] = await client.batch(
  [
    { sql: "update accounts set role=?, generation=generation+1 where id=? and role<>? returning name", args: [role, id, role] },
    { sql: "update sessions set expires=0 where account=? and changes()>0", args: [id] },
  ],
  "write"
);
if (!result.rows.length) throw new Error("Unknown account or role already set.");
console.log(result.rows[0].name, role, "— sign in again");
