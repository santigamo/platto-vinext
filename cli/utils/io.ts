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
      default:
        throw new Error(`Unknown flag: ${flag}`);
    }
  }

  if (!parsed.imagePath) {
    throw new Error(
      "Usage: pnpm cli:ingest <image-path> [--dry-run] [--yes] [--force] [--store-raw] [--prompt-version v1] [--max-retries 2]",
    );
  }

  return parsed;
}

export async function askForConfirmation(prompt: string): Promise<boolean> {
  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question(`${prompt} [y/N]: `);
    return ["y", "yes", "s", "si"].includes(answer.trim().toLowerCase());
  } finally {
    rl.close();
  }
}
