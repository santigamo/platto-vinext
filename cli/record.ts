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

  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    const progress = `(${i + 1}/${images.length})`;
    await runStep(args, `Ingest ${progress}`, [
      "pnpm",
      [
        "cli:ingest",
        img,
        "--yes",
        ...(args.preferencesPath
          ? ["--preferences", args.preferencesPath]
          : []),
      ],
    ]);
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

async function runStep(
  args: ReturnType<typeof parseRecordArgs>,
  name: string,
  step: Step,
) {
  await pauseIfEnabled(args, `Ready for: ${name}`);
  const [command, cmdArgs] = step;
  console.log(`$ ${[command, ...cmdArgs].join(" ")}`);
  await runCommand(command, cmdArgs);
  console.log("");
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

async function runCommand(command: string, args: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env: process.env,
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(`Command failed (${code}): ${command} ${args.join(" ")}`),
      );
    });
  });
}

main().catch((error) => {
  console.error(
    "record failed:",
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
