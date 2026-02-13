import { describe, expect, it } from "vitest";

import { parseIngestArgs } from "./io";

describe("parseIngestArgs", () => {
  it("parses --ocr-only flag", () => {
    const args = parseIngestArgs(["./diet.jpg", "--ocr-only"]);
    expect(args.ocrOnly).toBe(true);
  });

  it("parses --ocr-text flag", () => {
    const args = parseIngestArgs(["./diet.jpg", "--ocr-text", "./ocr.txt"]);
    expect(args.ocrTextPath).toBe("./ocr.txt");
  });

  it("rejects --ocr-only with --ocr-text", () => {
    expect(() =>
      parseIngestArgs(["./diet.jpg", "--ocr-only", "--ocr-text", "./ocr.txt"]),
    ).toThrow(/either/i);
  });

  it("uses normal ingest mode by default", () => {
    const args = parseIngestArgs(["./diet.jpg"]);
    expect(args.ocrOnly).toBe(false);
  });
});
