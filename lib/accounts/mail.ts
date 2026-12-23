import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { createTransport } from "nodemailer";

export async function deliverCode(to: string, code: string, recovery: boolean | "reclaim") {
  const subject = recovery === "reclaim" ? "Bekreft kontoen din på Dykkepedia" : recovery ? "Gjenopprett tilgangen til Dykkepedia" : "Bekreft e-postadressen din";
  const text = `${subject}\n\nKode: ${code}\n\nKoden er gyldig i 15 minutter. Ikke del den med noen. Hvis du ikke ba om koden, kan du se bort fra denne meldingen.`;
  return deliverMail(to, subject, text);
}

export async function deliverMail(to: string, subject: string, text: string, idempotencyKey?: string) {
  if (process.env.NODE_ENV !== "production") {
    await mkdir("data/local-mail", { recursive: true, mode: 0o700 });
    await writeFile(`data/local-mail/${Date.now()}-${randomUUID()}.txt`, `Til: ${to}\n${text}`, { mode: 0o600, flag: "wx" });
    return;
  }
  const url = process.env.ACCOUNT_SMTP_URL;
  const from = process.env.ACCOUNT_MAIL_FROM;
  const apiKey = process.env.ACCOUNT_RESEND_KEY;
  if (apiKey && from) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey, "Content-Type": "application/json",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: JSON.stringify({ from, to: [to], subject, text }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (!response.ok) throw Error("Account email delivery failed");
    return;
  }
  if (!url?.startsWith("smtps://") || !from) throw new Error("Missing account email configuration");
  await createTransport(url).sendMail({ from, to, subject, text });
}
