import { describe, expect, it } from "vitest";

import { parseListArgs } from "./io";

describe("parseListArgs", () => {
  it("parses basic resource and defaults", () => {
    const args = parseListArgs(["stats"]);
    expect(args.resource).toBe("stats");
    expect(args.limit).toBe(20);
    expect(args.unmapped).toBe(false);
  });

  it("supports dishes --unmapped --limit", () => {
    const args = parseListArgs(["dishes", "--unmapped", "--limit", "7"]);
    expect(args.resource).toBe("dishes");
    expect(args.unmapped).toBe(true);
    expect(args.limit).toBe(7);
  });

  it("rejects --unmapped for non-dishes resources", () => {
    expect(() => parseListArgs(["plans", "--unmapped"])).toThrowError();
  });
});
