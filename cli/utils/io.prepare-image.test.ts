import { describe, expect, it } from "vitest";

import { parsePrepareImageArgs } from "./io";

describe("parsePrepareImageArgs", () => {
  it("defaults output path for mp4 with _frame suffix", () => {
    const args = parsePrepareImageArgs(["/tmp/diet.mp4"]);
    expect(args.outPath).toBe("/tmp/diet_frame.jpg");
    expect(args.time).toBe("00:00:01");
  });

  it("defaults output path for heic without suffix", () => {
    const args = parsePrepareImageArgs(["/tmp/diet.heic"]);
    expect(args.outPath).toBe("/tmp/diet.jpg");
  });

  it("no-ops by default for jpg", () => {
    const args = parsePrepareImageArgs(["/tmp/diet.jpg"]);
    expect(args.outPath).toBe("/tmp/diet.jpg");
  });

  it("parses --out and --time", () => {
    const args = parsePrepareImageArgs([
      "/tmp/diet.mp4",
      "--out",
      "/tmp/out.jpg",
      "--time",
      "00:00:03",
    ]);
    expect(args.outPath).toBe("/tmp/out.jpg");
    expect(args.time).toBe("00:00:03");
  });
});
