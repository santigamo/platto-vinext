import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  appendPreferencesToSystemPrompt,
  loadPreferences,
  preferencesContextFor,
} from "./preferences";

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await rm(dir, { recursive: true, force: true });
    }
  }
});

describe("loadPreferences", () => {
  it("returns empty preferences when file does not exist", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "prefs-"));
    tempDirs.push(tempDir);

    const result = await loadPreferences({
      cwd: tempDir,
      pathOverride: "missing.md",
    });

    expect(result.exists).toBe(false);
    expect(result.sections.global).toBe("");
    expect(result.generate.hard).toEqual([]);
    expect(result.generate.freeSlots).toEqual([]);
    expect(result.generate.requireProteinShakeDaily).toBe(false);
  });

  it("loads sections and parse generate YAML block from Generate section", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "prefs-"));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, "preferences.md");

    await writeFile(
      filePath,
      [
        "# Preferences",
        "",
        "## Global",
        "- comprar rapido",
        "",
        "## Bootstrap (LLM)",
        "- preferir kefir",
        "",
        "## Generate",
        "```yaml",
        "hard:",
        '  - "Sin lactosa"',
        "soft:",
        '  - "Priorizar cenas ligeras"',
        "substitutions:",
        '  "yogur natural": "kefir"',
        "avoid:",
        '  - "higado"',
        "freeSlots:",
        '  - "post_almuerzo"',
        "requireProteinShakeDaily: true",
        "```",
      ].join("\n"),
      "utf8",
    );

    const result = await loadPreferences({ pathOverride: filePath });

    expect(result.exists).toBe(true);
    expect(result.sections.global).toContain("comprar rapido");
    expect(result.sections.bootstrap).toContain("preferir kefir");
    expect(result.generate.hard).toEqual(["Sin lactosa"]);
    expect(result.generate.soft).toEqual(["Priorizar cenas ligeras"]);
    expect(result.generate.substitutions["yogur natural"]).toBe("kefir");
    expect(result.generate.avoid).toEqual(["higado"]);
    expect(result.generate.freeSlots).toEqual(["post_almuerzo"]);
    expect(result.generate.requireProteinShakeDaily).toBe(true);
  });

  it("keeps backward compatibility with Generate (No-LLM) section", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "prefs-"));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, "preferences.md");

    await writeFile(
      filePath,
      [
        "# Preferences",
        "",
        "## Generate (No-LLM)",
        "```yaml",
        "hard:",
        '  - "Sin gluten"',
        "```",
      ].join("\n"),
      "utf8",
    );

    const result = await loadPreferences({ pathOverride: filePath });
    expect(result.generate.hard).toEqual(["Sin gluten"]);
  });

  it("applies deterministic truncation with warning", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "prefs-"));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, "preferences.md");
    const longText = ["## Global", ...Array.from({ length: 10 }, () => "abcde")]
      .join("\n")
      .repeat(5);
    await writeFile(filePath, longText, "utf8");

    const result = await loadPreferences({
      pathOverride: filePath,
      maxLines: 3,
      maxChars: 18,
    });

    expect(result.truncated).toBe(true);
    expect(result.warnings).toHaveLength(1);
    expect(result.sections.global.length).toBeLessThanOrEqual(18);
  });

  it("ignores invalid generate YAML without failing", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "prefs-"));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, "preferences.md");

    await writeFile(
      filePath,
      ["## Generate (No-LLM)", "```yaml", "hard: [", "```"].join("\n"),
      "utf8",
    );

    const result = await loadPreferences({ pathOverride: filePath });
    expect(result.generate.hard).toEqual([]);
    expect(result.generate.soft).toEqual([]);
    expect(result.warnings.some((item) => item.includes("ignored"))).toBe(true);
  });

  it("ignores invalid freeSlots values with warning", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "prefs-"));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, "preferences.md");

    await writeFile(
      filePath,
      [
        "## Generate",
        "```yaml",
        "freeSlots:",
        '  - "post_almuerzo"',
        '  - "media_manana"',
        "```",
      ].join("\n"),
      "utf8",
    );

    const result = await loadPreferences({ pathOverride: filePath });
    expect(result.generate.freeSlots).toEqual(["post_almuerzo"]);
    expect(
      result.warnings.some((item) => item.includes("freeSlots value")),
    ).toBe(true);
  });
});

describe("preferencesContextFor", () => {
  it("creates delimited LLM context when sections exist", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "prefs-"));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, "preferences.md");
    await writeFile(
      filePath,
      ["## Global", "- G1", "", "## Bootstrap (LLM)", "- B1"].join("\n"),
      "utf8",
    );

    const loaded = await loadPreferences({ pathOverride: filePath });
    const context = preferencesContextFor("bootstrap", loaded);
    const composed = appendPreferencesToSystemPrompt("BASE", context);

    expect(context).toContain("[USER_PREFERENCES_BEGIN]");
    expect(context).toContain("[USER_PREFERENCES_END]");
    expect(composed).toContain("BASE");
    expect(composed).toContain("Bootstrap (LLM)");
  });

  it("includes Global + Generate for generate scope", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "prefs-"));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, "preferences.md");
    await writeFile(
      filePath,
      [
        "## Global",
        "- G1",
        "",
        "## Generate",
        "- Los domingos comida libre",
      ].join("\n"),
      "utf8",
    );

    const loaded = await loadPreferences({ pathOverride: filePath });
    const context = preferencesContextFor("generate", loaded);

    expect(context).toContain("Global");
    expect(context).toContain("Generate");
    expect(context).toContain("domingos comida libre");
    expect(context).not.toContain("Bootstrap (LLM)");
  });
});
