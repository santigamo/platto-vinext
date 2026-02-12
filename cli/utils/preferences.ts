import { readFile } from "node:fs/promises";
import path from "node:path";

import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { MEAL_TYPES, type MealType } from "./schemas";

const DEFAULT_PREFERENCES_PATH = "data/preferences.md";
const DEFAULT_MAX_CHARS = 6000;
const DEFAULT_MAX_LINES = 120;

const generatePreferencesSchema = z
  .object({
    hard: z.array(z.string()).optional(),
    soft: z.array(z.string()).optional(),
    substitutions: z.record(z.string(), z.string()).optional(),
    avoid: z.array(z.string()).optional(),
    freeSlots: z.array(z.string()).optional(),
    requireProteinShakeDaily: z.boolean().optional(),
  })
  .passthrough();

type PreferencesSections = {
  global: string;
  bootstrap: string;
  generate: string;
};

export type GeneratePreferences = {
  hard: string[];
  soft: string[];
  substitutions: Record<string, string>;
  avoid: string[];
  freeSlots: MealType[];
  requireProteinShakeDaily: boolean;
};

export type LoadedPreferences = {
  sourcePath: string;
  exists: boolean;
  truncated: boolean;
  warnings: string[];
  sections: PreferencesSections;
  generate: GeneratePreferences;
};

type LoadPreferencesOptions = {
  pathOverride?: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  maxChars?: number;
  maxLines?: number;
};

export async function loadPreferences(
  options: LoadPreferencesOptions = {},
): Promise<LoadedPreferences> {
  const cwd = options.cwd ?? process.cwd();
  const env = options.env ?? process.env;
  const sourcePath = resolvePreferencesPath(
    options.pathOverride ?? env.NUTRIPLAN_PREFERENCES,
    cwd,
  );

  const warnings: string[] = [];
  let markdown: string;
  try {
    markdown = await readFile(sourcePath, "utf8");
  } catch (error) {
    if (isMissingFileError(error)) {
      return emptyPreferences(sourcePath);
    }
    throw error;
  }

  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const maxLines = options.maxLines ?? DEFAULT_MAX_LINES;
  const limited = applyDeterministicLimit(markdown, maxChars, maxLines);
  if (limited.truncated) {
    warnings.push(
      `Preferences truncated to ${maxLines} lines and ${maxChars} chars (input ${limited.originalLines} lines / ${limited.originalChars} chars).`,
    );
  }

  const sections = {
    global: extractMarkdownSection(limited.text, "Global"),
    bootstrap: extractMarkdownSection(limited.text, "Bootstrap (LLM)"),
    generate: extractGenerateSection(limited.text),
  };

  const generate = parseGeneratePreferencesFromSection(
    sections.generate,
    warnings,
  );

  return {
    sourcePath,
    exists: true,
    truncated: limited.truncated,
    warnings,
    sections,
    generate,
  };
}

export function preferencesContextFor(
  scope: "bootstrap" | "ingest" | "generate",
  preferences: LoadedPreferences,
): string {
  const blocks: string[] = [];
  if (preferences.sections.global) {
    blocks.push(`Global\n${preferences.sections.global}`);
  }
  if (
    (scope === "bootstrap" || scope === "ingest") &&
    preferences.sections.bootstrap
  ) {
    blocks.push(`Bootstrap (LLM)\n${preferences.sections.bootstrap}`);
  }
  if (scope === "generate" && preferences.sections.generate) {
    blocks.push(`Generate\n${preferences.sections.generate}`);
  }

  if (blocks.length === 0) {
    return "";
  }

  return [
    "[USER_PREFERENCES_BEGIN]",
    `Context: ${scope}. Honor these preferences unless they conflict with strict schema/output constraints.`,
    ...blocks,
    "[USER_PREFERENCES_END]",
  ].join("\n\n");
}

export function appendPreferencesToSystemPrompt(
  basePrompt: string,
  preferencesContext: string,
): string {
  if (!preferencesContext.trim()) {
    return basePrompt;
  }
  return `${basePrompt}\n\n${preferencesContext}`;
}

function parseGeneratePreferencesFromSection(
  generateSection: string,
  warnings: string[],
): GeneratePreferences {
  const empty = emptyGeneratePreferences();
  if (!generateSection) {
    return empty;
  }

  const match = /```yaml\s*([\s\S]*?)```/i.exec(generateSection);
  if (!match) {
    return empty;
  }

  try {
    const parsed = parseYaml(match[1]);
    const validated = generatePreferencesSchema.safeParse(parsed);
    if (!validated.success) {
      warnings.push(
        `Generate YAML block is invalid and was ignored: ${validated.error.issues[0]?.message ?? "invalid format"}.`,
      );
      return empty;
    }

    return {
      hard: sanitizeStringArray(validated.data.hard),
      soft: sanitizeStringArray(validated.data.soft),
      substitutions: sanitizeSubstitutions(validated.data.substitutions),
      avoid: sanitizeStringArray(validated.data.avoid),
      freeSlots: sanitizeFreeSlots(validated.data.freeSlots, warnings),
      requireProteinShakeDaily:
        validated.data.requireProteinShakeDaily ?? false,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    warnings.push(
      `Generate YAML block could not be parsed and was ignored: ${message}.`,
    );
    return empty;
  }
}

function sanitizeStringArray(values: string[] | undefined): string[] {
  if (!values) {
    return [];
  }
  return values
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

function sanitizeSubstitutions(
  substitutions: Record<string, string> | undefined,
): Record<string, string> {
  if (!substitutions) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(substitutions)
      .map(([from, to]) => [from.trim(), to.trim()] as const)
      .filter(([from, to]) => from.length > 0 && to.length > 0),
  );
}

function sanitizeFreeSlots(
  values: string[] | undefined,
  warnings: string[],
): MealType[] {
  if (!values) {
    return [];
  }

  const validSlots = new Set<string>(MEAL_TYPES);
  const seen = new Set<string>();
  const slots: MealType[] = [];

  for (const rawValue of values) {
    const value = rawValue.trim();
    if (!value) {
      continue;
    }
    if (!validSlots.has(value)) {
      warnings.push(
        `Generate YAML freeSlots value "${value}" is invalid and was ignored.`,
      );
      continue;
    }
    if (seen.has(value)) {
      continue;
    }
    seen.add(value);
    slots.push(value as MealType);
  }

  return slots;
}

function extractMarkdownSection(markdown: string, heading: string): string {
  const headingPattern = new RegExp(
    `^##\\s+${escapeRegExp(heading)}\\s*$`,
    "m",
  );
  const match = headingPattern.exec(markdown);
  if (!match) {
    return "";
  }

  const start = match.index + match[0].length;
  const rest = markdown.slice(start);
  const nextHeading = /^##\s+/m.exec(rest);
  const section = rest.slice(0, nextHeading?.index ?? rest.length);
  return section.trim();
}

function extractGenerateSection(markdown: string): string {
  const generateSection = extractMarkdownSection(markdown, "Generate");
  if (generateSection) {
    return generateSection;
  }
  return extractMarkdownSection(markdown, "Generate (No-LLM)");
}

function applyDeterministicLimit(
  markdown: string,
  maxChars: number,
  maxLines: number,
): {
  text: string;
  truncated: boolean;
  originalChars: number;
  originalLines: number;
} {
  const originalChars = markdown.length;
  const lines = markdown.split(/\r?\n/);
  const originalLines = lines.length;

  let text = markdown;
  let truncated = false;

  if (lines.length > maxLines) {
    text = lines.slice(0, maxLines).join("\n");
    truncated = true;
  }
  if (text.length > maxChars) {
    text = text.slice(0, maxChars);
    truncated = true;
  }

  return { text, truncated, originalChars, originalLines };
}

function resolvePreferencesPath(
  configuredPath: string | undefined,
  cwd: string,
) {
  const candidate = configuredPath ?? DEFAULT_PREFERENCES_PATH;
  return path.isAbsolute(candidate) ? candidate : path.resolve(cwd, candidate);
}

function emptyPreferences(sourcePath: string): LoadedPreferences {
  return {
    sourcePath,
    exists: false,
    truncated: false,
    warnings: [],
    sections: {
      global: "",
      bootstrap: "",
      generate: "",
    },
    generate: emptyGeneratePreferences(),
  };
}

function emptyGeneratePreferences(): GeneratePreferences {
  return {
    hard: [],
    soft: [],
    substitutions: {},
    avoid: [],
    freeSlots: [],
    requireProteinShakeDaily: false,
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isMissingFileError(error: unknown): error is NodeJS.ErrnoException {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
