import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AccountPanel } from "@/components/accounts/account-panel";
import { Who } from "@/components/history/version-parts";

vi.mock("@simplewebauthn/browser", () => ({
  startRegistration: async () => ({ id: "new-key" }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function openPanel(requested = "Dykker") {
  const posts: object[] = [];
  let registered = false;
  vi.stubGlobal("PublicKeyCredential", class {});
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    if (init.method !== "POST") return Response.json({ user: registered ? { name: "Dykker", email: "test@example.invalid" } : null });
    const body = JSON.parse(String(init.body));
    posts.push(body);
    if (body.action === "finish") registered = true;
    return Response.json(body.action === "reclaim" ? { options: {} } : { ok: true });
  });
  render(<AccountPanel requested={requested} claiming={!!requested} />);
  return posts;
}

it("starts reclaim from login with just an address and keeps it on retry", async () => {
  const posts = openPanel("");
  fireEvent.click(await screen.findByText("Ta tilbake tidligere brukernavn"));
  expect(screen.queryByLabelText("Tidligere brukernavn")).toBeNull();
  fireEvent.change(screen.getByLabelText("E-postadresse"), { target: { value: "test@example.invalid" } });
  fireEvent.click(screen.getByText("Send engangskode på e-post"));
  fireEvent.click(await screen.findByText("Endre opplysninger eller be om ny kode"));
  expect(screen.getByDisplayValue("test@example.invalid")).toBeTruthy();
  expect(posts).toEqual([{ action: "request-reclaim", profile: "", value: "test@example.invalid", evidence: "" }]);
});

it("keeps the archive proof, emailed code and fresh passkey in separate steps", async () => {
  const posts = openPanel();
  fireEvent.click(await screen.findByText("Hent eller skriv inn arkivkode"));
  const archive = await screen.findByRole("link", { name: /hent overføringskoden/ });
  expect(archive.getAttribute("href")).toBe("https://arkiv.dykkepedia.com/mediawiki/index.php?title=Spesial:OverforKonto");
  fireEvent.change(screen.getByLabelText("E-postadresse"), { target: { value: "test@example.invalid" } });
  fireEvent.change(screen.getByLabelText("Overføringskode fra arkivet"), { target: { value: "archive-code" } });
  fireEvent.click(screen.getByText("Send engangskode på e-post"));
  fireEvent.change(await screen.findByLabelText("Engangskode"), { target: { value: "email-code" } });
  fireEvent.click(screen.getByText("Opprett passnøkkel"));
  expect((await screen.findByText("Se profil")).getAttribute("href")).toBe("/bidragsyter/Dykker");
  expect(posts).toEqual([
    { action: "request-reclaim", value: "test@example.invalid", profile: "Dykker", evidence: "archive-code" },
    { action: "reclaim", value: "email-code" },
    { action: "finish", response: { id: "new-key" } },
  ]);
  expect(screen.getByText("Send søknad")).toBeTruthy();
});

it("never includes the archive code in an invitation request", async () => {
  const posts = openPanel();
  fireEvent.click(await screen.findByText("Hent eller skriv inn arkivkode"));
  fireEvent.change(await screen.findByLabelText("Overføringskode fra arkivet"), { target: { value: "archive-code" } });
  fireEvent.click(screen.getByText(/Be om invitasjon/));
  fireEvent.change(screen.getByLabelText("E-postadresse"), { target: { value: "other@example.invalid" } });
  fireEvent.click(screen.getByText("Send forespørsel"));
  await screen.findByRole("status");
  expect(posts).toEqual([{ action: "request-invite", value: "other@example.invalid", profile: "Dykker" }]);
});

it("keeps archived attribution distinct from signed edits under the same name", () => {
  const by = { name: "A B", slug: "Bruker:A_B" };
  const { rerender } = render(<Who version={{ by, key: "1", source: "site" }} />);
  expect(screen.getByRole("link").getAttribute("href")).toBe("/bidragsyter/A%20B");
  rerender(<Who version={{ by, key: "w1", source: "wiki" }} />);
  expect(screen.getByRole("link").getAttribute("href")).toBe("/wiki/Bruker:A_B");
});
