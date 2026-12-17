import { db } from "@/lib/db";
import { hash, secret, sessionCookie } from "@/lib/accounts/session";

export async function testSession(role: "member" | "admin") {
  const id = crypto.randomUUID();
  const token = secret();
  await (
    await db()
  ).batch(
    [
      { sql: "insert into accounts(id,name,name_key,role,created) values(?,?,?,?,?)", args: [id, id, id, role, Date.now()] },
      { sql: "insert into credentials(id,account,public_key,counter,created) values(?,?,?,0,?)", args: [id, id, "test", Date.now()] },
      { sql: "insert into sessions values(?,?,?,?,?)", args: [hash(token), id, id, Date.now(), Date.now() + 600000] },
    ],
    "write"
  );
  return sessionCookie + "=" + token;
}
