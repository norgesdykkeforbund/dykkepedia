import { createHmac, createPublicKey, timingSafeEqual, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { nameKey } from "./names";
import { db } from "@/lib/db";
import { hash } from "./session";

type Directory = {
  key: string;
  users: { id: number; name: string; digest: string }[];
  publicKey: string;
  adminDigests: string[];
  sysops: number[];
  activeIds?: number[];
};
export type Enrollment = { name: string; email: string; legacyId: number | null; activityBased?: boolean };

function directory(): Directory | null {
  const path = process.env.ACCOUNT_LEGACY_FILE;
  return path ? JSON.parse(readFileSync(path, "utf8")) : null;
}

function digest(data: Directory, email: string) {
  return createHmac("sha256", Buffer.from(data.key, "hex")).update(email).digest("hex");
}

export function reservedLegacyName(name: string) {
  return directory()?.users.some(row => nameKey(row.name) === nameKey(name)) ?? false;
}

// Recheck eligibility at challenge creation and again before committing the passkey.
export function enrollmentRole(proof: Enrollment) {
  const data = directory();
  if (!data) return null;
  const mail = digest(data, proof.email);
  const admin = data.adminDigests.includes(mail);
  if (proof.legacyId === null) {
    return admin && !data.users.some(row => row.digest === mail) ? "admin" : null;
  }
  const user = data.users.find(row => row.id === proof.legacyId && row.name === proof.name && row.digest === mail);
  if (!user) return null;
  // When several accounts used one address, only the original sysop gets its privileges.
  const unique = data.users.filter(row => row.digest === mail).length === 1;
  if (proof.activityBased && (!unique || admin || data.sysops.includes(user.id) || !data.activeIds?.includes(user.id))) return null;
  if (data.sysops.includes(user.id)) return "admin";
  if (admin) return unique ? "admin" : null;
  return "member";
}

export async function checkTransfer(profile: string, email: string, evidence: string): Promise<Enrollment | null> {
  const data = directory();
  if (!data) return null;
  if (!evidence) {
    const mail = digest(data, email);
    const user = data.users.find(row => row.digest === mail && (!profile || nameKey(row.name) === nameKey(profile)));
    if (!user || !data.activeIds?.includes(user.id)) return null;
    const proof = { name: user.name, email, legacyId: user.id, activityBased: true };
    return enrollmentRole(proof) === "member" ? proof : null;
  }
  const match = /^(dk1\.([1-9]\d{0,9})\.(\d{10})\.[0-9a-f]{24})\.([a-zA-Z0-9_-]{86})$/.exec(evidence);
  if (!match) return null;
  const [, payload, id, timestamp, signature] = match;
  const age = Date.now() - Number(timestamp) * 1000;
  if (age < -30_000 || age >= 900_000) return null;
  const key = createPublicKey({ format: "jwk", key: { kty: "OKP", crv: "Ed25519", x: data.publicKey } });
  if (!verify(null, Buffer.from(payload), key, Buffer.from(signature, "base64url"))) return null;
  const user = data.users.find(row => row.id === Number(id) && (!profile || nameKey(row.name) === nameKey(profile)));
  if (!user || !timingSafeEqual(Buffer.from(user.digest, "hex"), Buffer.from(digest(data, email), "hex"))) return null;
  const claimed = await (await db()).execute({
    sql: `insert or ignore into account_tokens(digest,purpose,payload,expires)
          select ?, 'used-transfer', '{}', ? where not exists(select 1 from accounts where name_key=? or email=?)`,
    args: [hash(payload), Number(timestamp) * 1000 + 900_000, nameKey(user.name), email],
  });
  return claimed.rowsAffected ? { name: user.name, email, legacyId: user.id } : null;
}
