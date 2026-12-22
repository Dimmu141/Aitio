import { afterEach, describe, expect, it, vi } from "vitest";
import { politeFetch } from "./http";

afterEach(() => vi.unstubAllGlobals());

describe("politeFetch", () => {
  it("spaces requests to one host even when they start together, and lets hosts run side by side", async () => {
    const sent: Array<{ host: string; at: number }> = [];
    vi.stubGlobal("fetch", async (url: string) => {
      sent.push({ host: new URL(url).host, at: Date.now() });
      return new Response("", { status: 200 });
    });
    await Promise.all([
      politeFetch("https://a.example/1"),
      politeFetch("https://a.example/2"),
      politeFetch("https://b.example/1"),
    ]);
    const at = (host: string) => sent.filter((request) => request.host === host).map((request) => request.at);
    // robots.txt plus the pages.
    expect(at("a.example")).toHaveLength(3);
    expect(at("b.example")).toHaveLength(2);
    const [first, second, third] = at("a.example");
    expect(second - first).toBeGreaterThanOrEqual(950);
    expect(third - second).toBeGreaterThanOrEqual(950);
    expect(Math.abs(at("b.example")[0] - first)).toBeLessThan(500);
  });
});
