import { accountsEnabled } from "@/lib/accounts/enabled";
import { createHash, randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { db, localEdits } from "@/lib/db";

export const secure = process.env.NODE_ENV === "production";
export const localModerator = "local-development-moderator";
export const localMode = () => process.env.NODE_ENV === "development" && process.env.DK_LOCAL_MODERATOR === "1" && !process.env.VERCEL && localEdits;
export const sessionCookie = secure ? "__Host-dk_session" : localMode() ? "dk_dev_session" : "dk_session";
export const flowCookie = secure ? "__Host-dk_flow" : "dk_flow";
export const cookieOptions = { httpOnly: true, secure, sameSite: "lax", path: "/" } as const;
export const secret = () => randomBytes(32).toString("base64url");
export const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export const lifetime = 14 * 86400;

export async function session(value?: string) {
  if (!accountsEnabled || !value) return null;
  const row = (
    await (
      await db()
    ).execute({
      sql: `select a.id, a.name, a.role, a.email, a.generation, s.created, s.credential
          from sessions s join accounts a on a.id=s.account join credentials c on s.credential=c.id and c.account=s.account
          where s.digest=? and s.expires>? and c.revoked is null`,
      args: [hash(value), Date.now()],
    })
  ).rows[0];
  if (row?.id === localModerator && !localMode()) return null;
  return row
    ? {
        id: String(row.id),
        name: String(row.name),
        admin: row.role === "admin",
        email: row.email ? String(row.email) : null,
        generation: Number(row.generation),
        created: Number(row.created),
        credential: String(row.credential),
      }
    : null;
}

export const currentAccount = (request: NextRequest) => session(request.cookies.get(sessionCookie)?.value);
export type Account = NonNullable<Awaited<ReturnType<typeof session>>>;
