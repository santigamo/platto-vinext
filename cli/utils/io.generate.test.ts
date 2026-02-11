import { describe, expect, it } from "vitest";

import { parseGenerateArgs } from "./io";

describe("parseGenerateArgs", () => {
  it("parses --no-llm flag", () => {
    const args = parseGenerateArgs([
      "--week-start",
      "2026-02-16",
      "--no-llm",
    ]);

    expect(args.noLlm).toBe(true);
  });

  it("uses llm mode by default", () => {
    const args = parseGenerateArgs(["--week-start", "2026-02-16"]);
    expect(args.noLlm).toBe(false);
  });

  it("rejects non-monday --week-start", () => {
    expect(() =>
      parseGenerateArgs(["--week-start", "2026-02-17"]),
    ).toThrow(/monday/i);
  });
});
