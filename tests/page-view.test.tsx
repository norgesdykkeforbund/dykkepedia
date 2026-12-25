import { render, cleanup } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { PageView } from "@/components/page-view";

let path = "/wiki/Spring";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("counts a visible navigation once and sends only a known source on arrival", () => {
  const send = vi.fn().mockResolvedValue({});
  vi.stubGlobal("fetch", send);
  vi.spyOn(document, "referrer", "get").mockReturnValue("https://chatgpt.com/c/private?name=secret");
  const visible = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const view = () => <StrictMode><PageView /></StrictMode>;
  const { rerender } = render(view());
  expect(send).not.toHaveBeenCalled();
  visible.mockReturnValue("visible");
  document.dispatchEvent(new Event("visibilitychange"));
  document.dispatchEvent(new Event("visibilitychange"));
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][1]).toMatchObject({ credentials: "omit", referrerPolicy: "origin",
    body: JSON.stringify({ path, source: "chatgpt.com" }) });
  path = "/moderering/trafikk";
  rerender(view());
  path = "/wiki/Spring";
  rerender(view());
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1][1].body).toBe(JSON.stringify({ path }));
});
