import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WebMcp } from "@/components/webmcp";
import { WebMcpSupport } from "@/components/webmcp-support";

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, "modelContext");
  Reflect.deleteProperty(navigator, "modelContext");
  vi.unstubAllGlobals();
});

it("leaves search untouched in browsers without WebMCP or when registration is denied", () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  render(<WebMcp />);
  Object.assign(document, { modelContext: { registerTool: () => { throw new Error("Unavailable"); } } });
  render(<WebMcp />);
  expect(request).not.toHaveBeenCalled();
});

it("registers once, returns only public metadata and unregisters on unmount", async () => {
  const registerTool = vi.fn();
  const legacy = vi.fn();
  Object.assign(document, { modelContext: { registerTool } });
  Object.assign(navigator, { modelContext: { registerTool: legacy } });
  const { unmount, rerender } = render(<WebMcp />);
  rerender(<WebMcp />);
  expect(legacy).not.toHaveBeenCalled();
  expect(registerTool).toHaveBeenCalledTimes(1);
  const [tool, options] = registerTool.mock.calls[0];
  expect(tool.annotations.readOnlyHint).toBe(true);
  const request = vi.fn().mockResolvedValue(Response.json([
    { slug: "D/S_Afrika", title: "D/S Afrika", kind: "wreck", place: null, extra: "ignored" },
  ]));
  vi.stubGlobal("fetch", request);
  const { signal } = new AbortController();
  expect(await tool.execute({ query: " D/S & Å " }, { signal })).toEqual({
    results: [{ title: "D/S Afrika", kind: "wreck", place: null, url: location.origin + "/wiki/D%2FS_Afrika" }],
  });
  expect(request).toHaveBeenCalledWith("/api/sok?q=D%2FS+%26+%C3%85", {
    credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal,
  });
  unmount();
  expect(options.signal.aborted).toBe(true);
});

it("supports earlier clients and returns recoverable errors without leaking response bodies", async () => {
  const registerTool = vi.fn();
  const unregisterTool = vi.fn();
  Object.assign(navigator, { modelContext: { registerTool, unregisterTool } });
  const { unmount } = render(<WebMcp />);
  const [tool] = registerTool.mock.calls[0];
  const request = vi.fn().mockResolvedValue(new Response("private", { status: 500 }));
  vi.stubGlobal("fetch", request);
  for (const query of [" ", "A", "X".repeat(61), 1]) expect(await tool.execute({ query })).toHaveProperty("error");
  expect(request).not.toHaveBeenCalled();
  expect(await tool.execute({ query: "Spring" })).toEqual({ error: "Søket mislyktes. Prøv igjen senere." });
  unmount();
  expect(unregisterTool).toHaveBeenCalledWith("search_dykkepedia");
});

it("shows the WebMCP support notice only when the browser can register tools", async () => {
  // Unsupported browser: a notice pointing to the other surfaces, no errors.
  const { unmount } = render(<WebMcpSupport />);
  expect(await screen.findByText(/støtter ikke WebMCP/)).toBeTruthy();
  unmount();
  // Supported browser: the notice names the tool.
  Object.assign(document, { modelContext: { registerTool: () => {} } });
  render(<WebMcpSupport />);
  expect(await screen.findByText(/støtter WebMCP/)).toBeTruthy();
  expect(screen.getByText(/search_dykkepedia/)).toBeTruthy();
  // The earlier navigator.modelContext placement counts too.
  cleanup();
  Reflect.deleteProperty(document, "modelContext");
  Object.assign(navigator, { modelContext: { registerTool: () => {} } });
  render(<WebMcpSupport />);
  expect(await screen.findByText(/støtter WebMCP/)).toBeTruthy();
});
