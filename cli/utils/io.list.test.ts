import { describe, expect, it } from "vitest";

import { parseListArgs } from "./io";

describe("parseListArgs", () => {
  it("parses basic resource and defaults", () => {
    const args = parseListArgs(["stats"]);
    expect(args.resource).toBe("stats");
    expect(args.limit).toBe(20);
    expect(args.unmapped).toBe(false);
    expect(args.detail).toBe(false);
  });

  it("supports dishes --unmapped --limit", () => {
    const args = parseListArgs(["dishes", "--unmapped", "--limit", "7"]);
    expect(args.resource).toBe("dishes");
    expect(args.unmapped).toBe(true);
    expect(args.detail).toBe(false);
    expect(args.limit).toBe(7);
  });

  it("supports plans --detail", () => {
    const args = parseListArgs(["plans", "--detail"]);
    expect(args.resource).toBe("plans");
    expect(args.detail).toBe(true);
  });

  it("rejects --unmapped for non-dishes resources", () => {
    expect(() => parseListArgs(["plans", "--unmapped"])).toThrowError();
  });

  it("supports dishes --detail", () => {
    const args = parseListArgs(["dishes", "--detail"]);
    expect(args.resource).toBe("dishes");
    expect(args.detail).toBe(true);
  });

  it("rejects --detail for non-plans/dishes resources", () => {
    expect(() => parseListArgs(["rules", "--detail"])).toThrowError();
  });
});
