import { describe, expect, it } from "vitest";
import { mapPool } from "./pool";

const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("mapPool", () => {
  it("keeps the items' order and never exceeds the limit", async () => {
    let running = 0;
    let peak = 0;
    const results = await mapPool([30, 5, 15, 1, 10], 2, async (ms) => {
      running += 1;
      peak = Math.max(peak, running);
      await tick(ms);
      running -= 1;
      return ms * 2;
    });
    expect(results).toEqual([60, 10, 30, 2, 20]);
    expect(peak).toBe(2);
  });

  it("copes with fewer items than workers", async () => {
    expect(await mapPool([1], 4, async (n) => n)).toEqual([1]);
    expect(await mapPool([], 4, async (n) => n)).toEqual([]);
  });
});
