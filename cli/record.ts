import { spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";

import { parseRecordArgs, promptText } from "./utils/io";

async function main() {
  const args = parseRecordArgs(process.argv.slice(2).filter((a) => a !== "--"));

  if (args.clear) {
    clearScreen();
  }

  console.log("[record] Build-in-public run");
  console.log(`[record] diets_dir=${args.dietsDir}`);
  console.log(`[record] week_start=${args.weekStart}`);
  console.log(`[record] people=${args.people}`);
  console.log(`[record] pause=${args.pause ? "yes" : "no"}`);
  console.log("");

  const images = await listDietImages(args.dietsDir);
  if (images.length === 0) {
    throw new Error(`No diet images found in: ${args.dietsDir}`);
  }

  console.log(`[record] Found ${images.length} diet images:`);
  for (const img of images) {
    console.log(`- ${img}`);
  }
  console.log("");

  await pauseIfEnabled(args, "Start recording now?");

  const ingestFailures = await runIngestSteps({ args, images });
  if (ingestFailures > 0) {
    console.log(`[record] Ingest failures: ${ingestFailures}/${images.length}`);
    console.log("");
    if (!args.continueOnError) {
      throw new Error(
        "Stopping after ingest failures. Re-run with --continue-on-error to proceed anyway.",
      );
    }
  }

  if (!args.skipBootstrap) {
    await runStep(args, "Bootstrap", [
      "pnpm",
      [
        "cli:bootstrap",
        "--yes",
        ...(args.bootstrapMax ? ["--max", String(args.bootstrapMax)] : []),
        ...(args.preferencesPath
          ? ["--preferences", args.preferencesPath]
          : []),
      ],
    ]);
  } else {
    console.log("[record] Skipping bootstrap (may break generate/shopping).");
    console.log("");
  }

  await runStep(args, "Generate", [
    "pnpm",
    [
      "cli:generate",
      "--week-start",
      args.weekStart,
      "--people",
      String(args.people),
      "--yes",
      ...(args.allowUnmapped ? ["--allow-unmapped"] : []),
      ...(args.preferencesPath ? ["--preferences", args.preferencesPath] : []),
    ],
  ]);

  await runStep(args, "Plan (detail)", [
    "pnpm",
    ["cli:list", "plans", "--detail", "--limit", "1"],
  ]);

  await runStep(args, "Shopping", ["pnpm", ["cli:shopping", "--export"]]);

  console.log("[record] Done.");
}

type Step = [string, string[]];

async function runIngestSteps(params: {
  args: ReturnType<typeof parseRecordArgs>;
  images: string[];
}): Promise<number> {
  if (params.args.ingestConcurrency <= 1) {
    let failures = 0;
    for (let i = 0; i < params.images.length; i += 1) {
      const img = params.images[i];
      const progress = `(${i + 1}/${params.images.length})`;
      const ok = await runStep(params.args, `Ingest ${progress}`, [
        "pnpm",
        [
          "cli:ingest",
          img,
          "--yes",
          ...(params.args.preferencesPath
            ? ["--preferences", params.args.preferencesPath]
            : []),
        ],
      ]);
      if (!ok) {
        failures += 1;
        if (!params.args.continueOnError) {
          break;
        }
      }
    }
    return failures;
  }

  console.log(
    `[record] Ingest concurrency=${params.args.ingestConcurrency} (output will be printed per file after completion)`,
  );

  const results = await runInParallel({
    concurrency: params.args.ingestConcurrency,
    items: params.images,
    run: async (img, index) => {
      const progress = `(${index + 1}/${params.images.length})`;
      const command = "pnpm";
      const cmdArgs = [
        "cli:ingest",
        img,
        "--yes",
        ...(params.args.preferencesPath
          ? ["--preferences", params.args.preferencesPath]
          : []),
      ];
      const output = await runCommandCapture(command, cmdArgs);
      return { progress, img, output };
    },
  });

  let failures = 0;
  for (const result of results) {
    console.log(`[record] Ingest ${result.progress} ${result.img}`);
    process.stdout.write(result.output.stdout);
    process.stderr.write(result.output.stderr);
    if (result.output.exitCode !== 0) {
      failures += 1;
      console.log(
        `[record] Ingest failed (exit=${result.output.exitCode}): ${result.img}`,
      );
    }
    console.log("");
  }

  return failures;
}

async function runStep(
  args: ReturnType<typeof parseRecordArgs>,
  name: string,
  step: Step,
) {
  await pauseIfEnabled(args, `Ready for: ${name}`);
  const [command, cmdArgs] = step;
  console.log(`$ ${[command, ...cmdArgs].join(" ")}`);
  const exitCode = await runCommand(command, cmdArgs);
  if (exitCode !== 0) {
    console.log(`[record] Step failed (exit=${exitCode}): ${name}`);
    return false;
  }
  console.log("");
  return true;
}

async function pauseIfEnabled(
  args: ReturnType<typeof parseRecordArgs>,
  message: string,
) {
  if (!args.pause) {
    return;
  }
  await promptText(`[record] ${message} (press Enter) `);
}

function clearScreen() {
  process.stdout.write("\x1b[2J\x1b[H");
}

async function listDietImages(dietsDir: string): Promise<string[]> {
  const resolvedDir = path.resolve(dietsDir);
  const entries = await readdir(resolvedDir, { withFileTypes: true });
  const images = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => isImageFile(name))
    .map((name) => path.join(resolvedDir, name))
    .sort((a, b) => a.localeCompare(b));
  return images;
}

function isImageFile(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".png") ||
    lower.endsWith(".webp") ||
    lower.endsWith(".avif")
  );
}

async function runCommand(command: string, args: string[]): Promise<number> {
  return await new Promise<number>((resolve) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env: process.env,
    });
    child.on("error", () => resolve(1));
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function runCommandCapture(
  command: string,
  args: string[],
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return await new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });

    child.on("error", (error) => {
      stderr += `${String(error)}\n`;
      resolve({ exitCode: 1, stdout, stderr });
    });
    child.on("close", (code) => {
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });
  });
}

async function runInParallel<TItem, TResult>(params: {
  concurrency: number;
  items: TItem[];
  run: (item: TItem, index: number) => Promise<TResult>;
}): Promise<TResult[]> {
  const results: TResult[] = new Array(params.items.length);
  let nextIndex = 0;

  const workers = new Array(params.concurrency).fill(null).map(async () => {
    while (true) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      if (currentIndex >= params.items.length) {
        return;
      }
      const item = params.items[currentIndex];
      if (item === undefined) {
        throw new Error(`Missing item at index ${currentIndex}`);
      }
      results[currentIndex] = await params.run(item, currentIndex);
    }
  });

  await Promise.all(workers);
  return results;
}

main().catch((error) => {
  console.error(
    "record failed:",
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
