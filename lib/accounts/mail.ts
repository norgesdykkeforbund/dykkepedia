import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { createTransport } from "nodemailer";

export async function deliverCode(to: string, code: string, recovery: boolean) {
  const subject = recovery ? "Gjenopprett tilgangen til Dykkepedia" : "Bekreft e-postadressen din";
  const text = `${subject}\n\nKode: ${code}\n\nKoden er gyldig i 15 minutter. Ikke del den med noen. Hvis du ikke ba om koden, kan du se bort fra denne meldingen.`;
  if (process.env.NODE_ENV !== "production") {
    await mkdir("data/local-mail", { recursive: true, mode: 0o700 });
    await writeFile(`data/local-mail/${Date.now()}-${randomUUID()}.txt`, `Til: ${to}\n${text}`, { mode: 0o600, flag: "wx" });
    return;
  }
  const url = process.env.ACCOUNT_SMTP_URL;
  const from = process.env.ACCOUNT_MAIL_FROM;
  if (!url?.startsWith("smtps://") || !from) throw new Error("Missing account email configuration");
  await createTransport(url).sendMail({ from, to, subject, text });
}
