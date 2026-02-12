import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";

export type IngestCliArgs = {
  imagePath: string;
  dryRun: boolean;
  yes: boolean;
  force: boolean;
  storeRaw: boolean;
  promptVersion: string;
  maxRetries: number;
  preferencesPath?: string;
};

export type BootstrapCliArgs = {
  dish?: string;
  unmapped: boolean;
  max?: number;
  yes: boolean;
  edit: boolean;
  maxRetries: number;
  preferencesPath?: string;
};

export type GenerateCliArgs = {
  people: number;
  goal: "maintain" | "cut" | "bulk";
  variety: "conservative" | "balanced" | "aggressive";
  weekStart: string;
  noLlm: boolean;
  allowUnmapped: boolean;
  yes: boolean;
  excludeIngredient: string[];
  preferencesPath?: string;
};

export type ShoppingCliArgs = {
  peopleOverride: number | undefined;
  export: boolean;
  copy: boolean;
  roundGrams: number;
  roundMl: number;
};

export type ListCliArgs = {
  resource: "dishes" | "plans" | "rules" | "ingredients" | "stats";
  unmapped: boolean;
  detail: boolean;
  limit: number;
};

export type RecordCliArgs = {
  dietsDir: string;
  weekStart: string;
  people: number;
  clear: boolean;
  pause: boolean;
  continueOnError: boolean;
  ingestConcurrency: number;
  skipBootstrap: boolean;
  bootstrapMax?: number;
  allowUnmapped: boolean;
  preferencesPath?: string;
};

export function parseIngestArgs(argv: string[]): IngestCliArgs {
  const parsed: IngestCliArgs = {
    imagePath: "",
    dryRun: false,
    yes: false,
    force: false,
    storeRaw: false,
    promptVersion: "v1",
    maxRetries: 2,
    preferencesPath: undefined,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      if (!parsed.imagePath) {
        parsed.imagePath = token;
      } else {
        throw new Error(`Unexpected positional arg: ${token}`);
      }
      continue;
    }

    const [flag, inlineValue] = token.split("=", 2);
    switch (flag) {
      case "--dry-run":
        parsed.dryRun = true;
        break;
      case "--yes":
        parsed.yes = true;
        break;
      case "--force":
        parsed.force = true;
        break;
      case "--store-raw":
        parsed.storeRaw = true;
        break;
      case "--prompt-version": {
        const value = inlineValue ?? argv[i + 1];
        if (!value) {
          throw new Error("Missing value for --prompt-version");
        }
        if (!inlineValue) {
          i += 1;
        }
        parsed.promptVersion = value;
        break;
      }
      case "--max-retries": {
        const value = inlineValue ?? argv[i + 1];
        if (!value) {
          throw new Error("Missing value for --max-retries");
        }
        if (!inlineValue) {
          i += 1;
        }
        const parsedNumber = Number.parseInt(value, 10);
        if (!Number.isFinite(parsedNumber) || parsedNumber < 0) {
          throw new Error("--max-retries must be a non-negative integer");
        }
        parsed.maxRetries = parsedNumber;
        break;
      }
      case "--preferences": {
        const value = inlineValue ?? argv[i + 1];
        if (!value) {
          throw new Error("Missing value for --preferences");
        }
        if (!inlineValue) {
          i += 1;
        }
        parsed.preferencesPath = value;
        break;
      }
      default:
        throw new Error(`Unknown flag: ${flag}`);
    }
  }

  if (!parsed.imagePath) {
    throw new Error(
      "Usage: pnpm cli:ingest <image-path> [--dry-run] [--yes] [--force] [--store-raw] [--prompt-version v1] [--max-retries 2] [--preferences data/preferences.md]",
    );
  }

  return parsed;
}

export async function askForConfirmation(prompt: string): Promise<boolean> {
  const answer = await promptText(`${prompt} [y/N]: `);
  return ["y", "yes", "s", "si"].includes(answer.trim().toLowerCase());
}

export function parseBootstrapArgs(argv: string[]): BootstrapCliArgs {
  const parsed: BootstrapCliArgs = {
    dish: undefined,
    unmapped: true,
    max: undefined,
    yes: false,
    edit: false,
    maxRetries: 2,
    preferencesPath: undefined,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const [flag, inlineValue] = token.split("=", 2);

    switch (flag) {
      case "--dish": {
        const value = inlineValue ?? argv[i + 1];
        if (!value) {
          throw new Error("Missing value for --dish");
        }
        if (!inlineValue) {
          i += 1;
        }
        parsed.dish = value;
        break;
      }
      case "--unmapped":
        parsed.unmapped = true;
        break;
      case "--max": {
        const value = inlineValue ?? argv[i + 1];
        if (!value) {
          throw new Error("Missing value for --max");
        }
        if (!inlineValue) {
          i += 1;
        }
        const parsedNumber = Number.parseInt(value, 10);
        if (!Number.isFinite(parsedNumber) || parsedNumber <= 0) {
          throw new Error("--max must be a positive integer");
        }
        parsed.max = parsedNumber;
        break;
      }
      case "--yes":
        parsed.yes = true;
        break;
      case "--edit":
        parsed.edit = true;
        break;
      case "--max-retries": {
        const value = inlineValue ?? argv[i + 1];
        if (!value) {
          throw new Error("Missing value for --max-retries");
        }
        if (!inlineValue) {
          i += 1;
        }
        const parsedNumber = Number.parseInt(value, 10);
        if (!Number.isFinite(parsedNumber) || parsedNumber < 0) {
          throw new Error("--max-retries must be a non-negative integer");
        }
        parsed.maxRetries = parsedNumber;
        break;
      }
      case "--preferences": {
        const value = inlineValue ?? argv[i + 1];
        if (!value) {
          throw new Error("Missing value for --preferences");
        }
        if (!inlineValue) {
          i += 1;
        }
        parsed.preferencesPath = value;
        break;
      }
      default:
        if (token.startsWith("--")) {
          throw new Error(`Unknown flag: ${flag}`);
        }
        throw new Error(`Unexpected positional arg: ${token}`);
    }
  }

  return parsed;
}

export function parseGenerateArgs(argv: string[]): GenerateCliArgs {
  const parsed: GenerateCliArgs = {
    people: 1,
    goal: "maintain",
    variety: "conservative",
    weekStart: "",
    noLlm: false,
    allowUnmapped: false,
    yes: false,
    excludeIngredient: [],
    preferencesPath: undefined,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const [flag, inlineValue] = token.split("=", 2);

    const readValue = (name: string) => {
      const value = inlineValue ?? argv[i + 1];
      if (!value) {
        throw new Error(`Missing value for ${name}`);
      }
      if (!inlineValue) {
        i += 1;
      }
      return value;
    };

    switch (flag) {
      case "--people": {
        const value = Number.parseInt(readValue("--people"), 10);
        if (!Number.isFinite(value) || value <= 0 || value > 20) {
          throw new Error("--people must be an integer between 1 and 20");
        }
        parsed.people = value;
        break;
      }
      case "--goal": {
        const value = readValue("--goal");
        if (!["maintain", "cut", "bulk"].includes(value)) {
          throw new Error("--goal must be one of maintain|cut|bulk");
        }
        parsed.goal = value as GenerateCliArgs["goal"];
        break;
      }
      case "--variety": {
        const value = readValue("--variety");
        if (!["conservative", "balanced", "aggressive"].includes(value)) {
          throw new Error(
            "--variety must be one of conservative|balanced|aggressive",
          );
        }
        parsed.variety = value as GenerateCliArgs["variety"];
        break;
      }
      case "--week-start":
        parsed.weekStart = readValue("--week-start");
        break;
      case "--no-llm":
        parsed.noLlm = true;
        break;
      case "--allow-unmapped":
        parsed.allowUnmapped = true;
        break;
      case "--yes":
        parsed.yes = true;
        break;
      case "--exclude-ingredient":
        parsed.excludeIngredient.push(readValue("--exclude-ingredient"));
        break;
      case "--preferences":
        parsed.preferencesPath = readValue("--preferences");
        break;
      default:
        if (token.startsWith("--")) {
          throw new Error(`Unknown flag: ${flag}`);
        }
        throw new Error(`Unexpected positional arg: ${token}`);
    }
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.weekStart)) {
    throw new Error("Missing or invalid --week-start (expected YYYY-MM-DD)");
  }

  const [year, month, day] = parsed.weekStart.split("-").map(Number);
  const baseMs = Date.UTC(year, month - 1, day, 12, 0, 0);
  const dayOfWeek = new Date(baseMs).getUTCDay(); // 0=Sun, 1=Mon, ...
  if (dayOfWeek !== 1) {
    throw new Error("--week-start must be a Monday (YYYY-MM-DD)");
  }

  return parsed;
}

export function parseShoppingArgs(argv: string[]): ShoppingCliArgs {
  const parsed: ShoppingCliArgs = {
    peopleOverride: undefined,
    export: false,
    copy: false,
    roundGrams: 5,
    roundMl: 10,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const [flag, inlineValue] = token.split("=", 2);

    const readValue = (name: string) => {
      const value = inlineValue ?? argv[i + 1];
      if (!value) {
        throw new Error(`Missing value for ${name}`);
      }
      if (!inlineValue) {
        i += 1;
      }
      return value;
    };

    switch (flag) {
      case "--people": {
        const value = Number.parseInt(readValue("--people"), 10);
        if (!Number.isFinite(value) || value <= 0 || value > 20) {
          throw new Error("--people must be an integer between 1 and 20");
        }
        parsed.peopleOverride = value;
        break;
      }
      case "--export":
        parsed.export = true;
        break;
      case "--copy":
        parsed.copy = true;
        parsed.export = true;
        break;
      case "--round": {
        const value = readValue("--round");
        const parts = value.split(",");
        for (const part of parts) {
          const [rawKey, rawNumber] = part.split("=", 2);
          const key = rawKey.trim();
          const roundValue = Number.parseInt(rawNumber ?? "", 10);
          if (!Number.isFinite(roundValue) || roundValue <= 0) {
            throw new Error(`Invalid rounding value in --round: ${part}`);
          }
          if (key === "grams") {
            parsed.roundGrams = roundValue;
          } else if (key === "ml") {
            parsed.roundMl = roundValue;
          } else {
            throw new Error(`Unknown --round key: ${key}`);
          }
        }
        break;
      }
      default:
        if (token.startsWith("--")) {
          throw new Error(`Unknown flag: ${flag}`);
        }
        throw new Error(`Unexpected positional arg: ${token}`);
    }
  }

  return parsed;
}

export function parseListArgs(argv: string[]): ListCliArgs {
  if (argv.length === 0) {
    throw new Error(
      "Usage: pnpm cli:list -- <dishes|plans|rules|ingredients|stats> [--unmapped] [--detail] [--limit N]",
    );
  }

  const [resourceRaw, ...rest] = argv;
  if (
    !["dishes", "plans", "rules", "ingredients", "stats"].includes(resourceRaw)
  ) {
    throw new Error(
      `Unknown list resource: ${resourceRaw}. Expected dishes|plans|rules|ingredients|stats`,
    );
  }

  const parsed: ListCliArgs = {
    resource: resourceRaw as ListCliArgs["resource"],
    unmapped: false,
    detail: false,
    limit: 20,
  };

  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    const [flag, inlineValue] = token.split("=", 2);

    switch (flag) {
      case "--unmapped":
        parsed.unmapped = true;
        break;
      case "--detail":
        parsed.detail = true;
        break;
      case "--limit": {
        const value = inlineValue ?? rest[i + 1];
        if (!value) {
          throw new Error("Missing value for --limit");
        }
        if (!inlineValue) {
          i += 1;
        }
        const parsedNumber = Number.parseInt(value, 10);
        if (!Number.isFinite(parsedNumber) || parsedNumber <= 0) {
          throw new Error("--limit must be a positive integer");
        }
        parsed.limit = parsedNumber;
        break;
      }
      default:
        throw new Error(`Unknown flag: ${flag}`);
    }
  }

  if (parsed.unmapped && parsed.resource !== "dishes") {
    throw new Error("--unmapped is only valid for the dishes resource");
  }
  if (
    parsed.detail &&
    parsed.resource !== "plans" &&
    parsed.resource !== "dishes"
  ) {
    throw new Error("--detail is only valid for the plans or dishes resource");
  }

  return parsed;
}

export async function promptText(prompt: string): Promise<string> {
  const rl = createInterface({ input, output });
  try {
    return await rl.question(prompt);
  } finally {
    rl.close();
  }
}

export function parseRecordArgs(argv: string[]): RecordCliArgs {
  const parsed: RecordCliArgs = {
    dietsDir: "data/diets",
    weekStart: "",
    people: 1,
    clear: true,
    pause: true,
    continueOnError: false,
    ingestConcurrency: 1,
    skipBootstrap: false,
    bootstrapMax: undefined,
    allowUnmapped: false,
    preferencesPath: undefined,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      throw new Error(`Unexpected positional arg: ${token}`);
    }

    const [flag, inlineValue] = token.split("=", 2);
    const readValue = (name: string) => {
      const value = inlineValue ?? argv[i + 1];
      if (!value) {
        throw new Error(`Missing value for ${name}`);
      }
      if (!inlineValue) {
        i += 1;
      }
      return value;
    };

    switch (flag) {
      case "--diets-dir":
        parsed.dietsDir = readValue("--diets-dir");
        break;
      case "--week-start":
        parsed.weekStart = readValue("--week-start");
        break;
      case "--people": {
        const value = Number.parseInt(readValue("--people"), 10);
        if (!Number.isFinite(value) || value <= 0 || value > 20) {
          throw new Error("--people must be an integer between 1 and 20");
        }
        parsed.people = value;
        break;
      }
      case "--no-clear":
        parsed.clear = false;
        break;
      case "--no-pause":
        parsed.pause = false;
        break;
      case "--continue-on-error":
        parsed.continueOnError = true;
        break;
      case "--ingest-concurrency": {
        const value = Number.parseInt(readValue("--ingest-concurrency"), 10);
        if (!Number.isFinite(value) || value <= 0 || value > 10) {
          throw new Error(
            "--ingest-concurrency must be an integer between 1 and 10",
          );
        }
        parsed.ingestConcurrency = value;
        break;
      }
      case "--skip-bootstrap":
        parsed.skipBootstrap = true;
        break;
      case "--bootstrap-max": {
        const value = Number.parseInt(readValue("--bootstrap-max"), 10);
        if (!Number.isFinite(value) || value <= 0) {
          throw new Error("--bootstrap-max must be a positive integer");
        }
        parsed.bootstrapMax = value;
        break;
      }
      case "--allow-unmapped":
        parsed.allowUnmapped = true;
        break;
      case "--preferences":
        parsed.preferencesPath = readValue("--preferences");
        break;
      default:
        throw new Error(`Unknown flag: ${flag}`);
    }
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.weekStart)) {
    throw new Error(
      "Missing or invalid --week-start (expected YYYY-MM-DD). Usage: pnpm cli:record --week-start YYYY-MM-DD [--diets-dir data/diets] [--people 2] [--no-clear] [--no-pause] [--continue-on-error] [--ingest-concurrency N] [--bootstrap-max N] [--skip-bootstrap] [--allow-unmapped] [--preferences data/preferences.md]",
    );
  }

  const [year, month, day] = parsed.weekStart.split("-").map(Number);
  const baseMs = Date.UTC(year, month - 1, day, 12, 0, 0);
  const dayOfWeek = new Date(baseMs).getUTCDay(); // 0=Sun, 1=Mon, ...
  if (dayOfWeek !== 1) {
    throw new Error("--week-start must be a Monday (YYYY-MM-DD)");
  }

  return parsed;
}
