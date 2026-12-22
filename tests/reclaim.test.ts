// @vitest-environment node
import { createHmac, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, expect, it, vi } from "vitest";

vi.mock("@/lib/accounts/mail", () => ({ deliverCode: vi.fn() }));
vi.mock("@simplewebauthn/server", async original => ({
  ...await original<typeof import("@simplewebauthn/server")>(),
  verifyRegistrationResponse: async ({ response }: { response: { id: string } }) => ({
    verified: response.id !== "invalid",
    registrationInfo: { credential: { id: response.id, counter: 0, publicKey: new Uint8Array([1]) } },
  }),
}));
const dir = mkdtempSync(join(tmpdir(), "dk-reclaim-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
process.env.EDITS_DATABASE_URL = "file:" + join(dir, "edits.sqlite");
process.env.ACCOUNT_LEGACY_FILE = join(dir, "directory.json");
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const key = randomBytes(32);
const digest = (email: string) => createHmac("sha256", key).update(email).digest("hex");
const admin = "admin@example.invalid";
const newAdmin = "new@example.invalid";
const member = "member@example.invalid";
writeFileSync(process.env.ACCOUNT_LEGACY_FILE, JSON.stringify({
  publicKey: publicKey.export({ format: "jwk" }).x, key: key.toString("hex"),
  activeIds: [2, 3, 4, 5], sysops: [2], adminDigests: [digest(admin), digest(newAdmin)],
  users: [
    { id: 1, name: "Eldre navn", digest: digest(member) },
    { id: 2, name: "Sysop", digest: digest(admin) },
    { id: 3, name: "Other", digest: digest(admin) },
    { id: 4, name: "Aktiv", digest: digest("active@example.invalid") },
    { id: 5, name: "Delt", digest: digest("shared@example.invalid") },
    { id: 6, name: "Annen", digest: digest("shared@example.invalid") },
  ],
}));

function signed(id: number, offset = 0) {
  const payload = "dk1." + id + "." + (Math.floor(Date.now() / 1000) + offset) + "." + randomBytes(12).toString("hex");
  return payload + "." + sign(null, Buffer.from(payload), privateKey).toString("base64url");
}

const request = async (body: object, cookie = "") => {
  const { POST } = await import("@/app/api/konto/route");
  return POST(new NextRequest("http://localhost:3333/api/konto", {
    method: "POST", body: JSON.stringify(body), headers: { origin: "http://localhost:3333", host: "localhost:3333", cookie },
  }));
};

it("requires a matching wiki login, current mailbox proof and new passkey before restoring a name", async () => {
  const { checkTransfer } = await import("@/lib/accounts/legacy");
  const { deliverCode } = await import("@/lib/accounts/mail");
  const { flowCookie, sessionCookie, session } = await import("@/lib/accounts/session");
  const { db } = await import("@/lib/db");
  const evidence = signed(1);
  for (const invalid of [signed(2), signed(1,-920), signed(1,120), evidence.replace("dk1.1.", "dk1.2."), ""]) {
    expect(await checkTransfer("Eldre navn", member, invalid)).toBeNull();
  }
  expect(await checkTransfer("Eldre navn", admin, evidence)).toBeNull();
  const body = { action: "request-reclaim", profile: "", value: member, evidence };
  for (const proof of ["invalid", evidence, evidence]) {
    expect(await (await request({ ...body, evidence: proof })).json()).toEqual({ ok: true });
  }
  expect(deliverCode).toHaveBeenCalledTimes(1);
  const code = vi.mocked(deliverCode).mock.calls[0][1];
  const start = await request({ action: "reclaim", value: code });
  expect(start.status).toBe(200);
  expect((await start.json()).options.user.name).toBe("Eldre navn");
  expect((await request({ action: "reclaim", value: code })).status).toBe(400);
  const client = await db();
  expect((await client.execute("select id from accounts")).rows).toHaveLength(0);
  const end = await request({ action: "finish", response: { id: "device" } }, flowCookie + "=" + start.cookies.get(flowCookie)!.value);
  expect(await session(end.cookies.get(sessionCookie)?.value)).toMatchObject({ name: "Eldre navn", admin: false, email: member });
  expect((await client.execute("select id from profile_claims")).rows).toHaveLength(0);
  expect(await checkTransfer("Eldre navn", member, signed(1))).toBeNull();
});

it("allows only approved admin enrollment and never infers the sysop from shared mail", async () => {
  const { enrollmentRole, reservedLegacyName } = await import("@/lib/accounts/legacy");
  const { deliverCode } = await import("@/lib/accounts/mail");
  const { flowCookie, sessionCookie, session } = await import("@/lib/accounts/session");
  expect(enrollmentRole({ name: "Sysop", legacyId: 2, email: admin })).toBe("admin");
  expect(enrollmentRole({ name: "Other", legacyId: 3, email: admin })).toBeNull();
  expect(enrollmentRole({ name: "Other", legacyId: null, email: admin })).toBeNull();
  expect(reservedLegacyName("ELDRE_navn")).toBe(true);
  vi.mocked(deliverCode).mockClear();
  for (const value of ["unlisted@example.invalid", admin, newAdmin]) {
    expect(await (await request({ action: "request-admin", profile: "NyttNavn", value })).json()).toEqual({ ok: true });
  }
  expect(deliverCode).toHaveBeenCalledTimes(1);
  expect(vi.mocked(deliverCode).mock.calls[0][0]).toBe(newAdmin);
  const start = await request({ action: "reclaim", value: vi.mocked(deliverCode).mock.calls[0][1] });
  const end = await request({ action: "finish", response: { id: "admin-device" } }, flowCookie + "=" + start.cookies.get(flowCookie)!.value);
  expect(await session(end.cookies.get(sessionCookie)?.value)).toMatchObject({ admin: true, email: newAdmin });
});

it("accepts an active contributor's matching mailbox, never shared, inactive or privileged identities", async () => {
  const { checkTransfer, enrollmentRole } = await import("@/lib/accounts/legacy");
  const email = "active@example.invalid";
  const proof = await checkTransfer("aktiv", email, "");
  expect(proof).toEqual({ name: "Aktiv", email, legacyId: 4, activityBased: true });
  expect(enrollmentRole(proof!)).toBe("member");
  expect(await checkTransfer("", email, "")).toEqual(proof);
  expect(await checkTransfer("Wrong", email, "")).toBeNull();
  for (const mail of [admin, member, "shared@example.invalid", "unknown@example.invalid"]) {
    expect(await checkTransfer("", mail, "")).toBeNull();
  }
  for (const [name, mail] of [["Aktiv", member], ["Eldre navn", member], ["Delt", "shared@example.invalid"], ["Sysop", admin]]) {
    expect(await checkTransfer(name, mail, "")).toBeNull();
  }
  expect(await checkTransfer("Aktiv", email, "invalid")).toBeNull();
});
