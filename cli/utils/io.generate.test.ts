import { describe, expect, it } from "vitest";

import { parseGenerateArgs } from "./io";

describe("parseGenerateArgs", () => {
  it("parses --no-llm flag", () => {
    const args = parseGenerateArgs([
      "--week-start",
      "2026-02-17",
      "--no-llm",
      "--days",
      "7",
    ]);

    expect(args.noLlm).toBe(true);
    expect(args.days).toBe(7);
  });

  it("uses llm mode by default", () => {
    const args = parseGenerateArgs(["--week-start", "2026-02-17"]);
    expect(args.noLlm).toBe(false);
  });
});
