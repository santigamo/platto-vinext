import { describe, expect, it } from "vitest";

import { hashText } from "./hash";
import { loadVersionedPrompt } from "./prompts";

describe("loadVersionedPrompt", () => {
  it("loads parse-diet-image prompt by version and computes hash", async () => {
    const artifact = await loadVersionedPrompt("parse-diet-image", "v1");

    expect(artifact.fileName).toBe("parse-diet-image.v1.txt");
    expect(artifact.prompt.length).toBeGreaterThan(0);
    expect(artifact.hash).toBe(hashText(artifact.prompt));
  });

  it("fails when prompt file for version does not exist", async () => {
    await expect(
      loadVersionedPrompt("parse-diet-image", "does-not-exist"),
    ).rejects.toThrow(
      "Prompt file not found for --prompt-version does-not-exist: prompts/parse-diet-image.does-not-exist.txt",
    );
  });
});
