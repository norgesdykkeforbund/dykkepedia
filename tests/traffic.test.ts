// @vitest-environment node
import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

it("passes only successful public reads and fixed sections to GoAccess", () => {
  const input = [
    "GET /wiki/Private title 200", "GET / 200", "GET /sok 200",
    "GET /wiki/A/rediger 200", "GET /konto 200", "GET /moderering 200",
    "GET /api/search 200", "GET /wiki/Missing 404", "POST / 200", "GET /images/a 200",
  ].map(line => `2026-12-23T09:12:00+00:00 ${line} 91\n`).join("");
  const output = execFileSync("bash", ["scripts/ops/traffic.sh", "--sections"], { input, encoding: "utf8" });
  expect(output).toBe(["/wiki", "/", "/sok"].map(section => `127.0.0.1 2026-12-23 09:12:00 ${section} 200 91\n`).join(""));
});
