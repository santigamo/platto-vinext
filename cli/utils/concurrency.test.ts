import { setTimeout as sleep } from "node:timers/promises";

import { describe, expect, it } from "vitest";

import { mapWithConcurrency, parseConcurrency } from "./concurrency";

describe("mapWithConcurrency", () => {
  it("preserves output order even when completion order differs", async () => {
    const values = [0, 1, 2, 3, 4];
    const result = await mapWithConcurrency(values, 3, async (value) => {
      await sleep((5 - value) * 2);
      return value * 10;
    });

    expect(result).toEqual([0, 10, 20, 30, 40]);
  });

  it("never exceeds the configured concurrency", async () => {
    const values = Array.from({ length: 10 }, (_, index) => index);
    let inFlight = 0;
    let maxInFlight = 0;

    await mapWithConcurrency(values, 3, async (value) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await sleep(5);
      inFlight -= 1;
      return value;
    });

    expect(maxInFlight).toBeGreaterThan(1);
    expect(maxInFlight).toBeLessThanOrEqual(3);
  });

  it("fails fast when mapper throws", async () => {
    await expect(
      mapWithConcurrency([1, 2, 3], 2, async (value) => {
        if (value === 1) {
          throw new Error("boom");
        }
        await sleep(5);
        return value;
      }),
    ).rejects.toThrow("boom");
  });

  it("returns empty list for empty input", async () => {
    const result = await mapWithConcurrency([], 5, async () => 0);
    expect(result).toEqual([]);
  });

  it("rejects invalid concurrency values", async () => {
    await expect(
      mapWithConcurrency([1], 0, async (value) => value),
    ).rejects.toThrow("concurrency must be an integer >= 1");
  });
});

describe("parseConcurrency", () => {
  it("returns default when env var is unset", () => {
    expect(parseConcurrency(undefined, 5, "TEST_CONCURRENCY")).toBe(5);
  });

  it("parses env var value when valid", () => {
    expect(parseConcurrency("3", 5, "TEST_CONCURRENCY")).toBe(3);
  });

  it("throws when env var value is invalid", () => {
    expect(() => parseConcurrency("0", 5, "TEST_CONCURRENCY")).toThrow(
      "TEST_CONCURRENCY must be an integer >= 1",
    );
  });
});
