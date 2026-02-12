import { spawn } from "node:child_process";
import path from "node:path";

import { parseRecordArgs, promptText } from "./utils/io";

async function main() {
  const args = parseRecordArgs(process.argv.slice(2).filter((a) => a !== "--"));

  if (args.clear) {
    clearScreen();
  }

  console.log("[record] Build-in-public run");
  console.log(`[record] image=${args.imagePath}`);
  console.log(`[record] week_start=${args.weekStart}`);
  console.log(`[record] people=${args.people}`);
  console.log(`[record] preview=${args.preview ? "yes" : "no"}`);
  console.log(`[record] pause=${args.pause ? "yes" : "no"}`);
  console.log("");

  if (args.preview) {
    console.log(`[record] Opening diet image preview: ${args.imagePath}`);
    await openPreview(args.imagePath);
    await pauseIfEnabled(args, "Image preview opened. Start recording now?");
  } else {
    await pauseIfEnabled(args, "Start recording now?");
  }

  await runStep(args, "Ingest", [
    "pnpm",
    [
      "cli:ingest",
      args.imagePath,
      "--yes",
      ...(args.preferencesPath ? ["--preferences", args.preferencesPath] : []),
    ],
  ]);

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

async function openPreview(imagePath: string): Promise<void> {
  const resolved = path.resolve(imagePath);
  if (process.platform === "darwin") {
    await runCommand("open", [resolved]);
    return;
  }
  if (process.platform === "win32") {
    await runCommand("cmd", ["/c", "start", "", resolved]);
    return;
  }
  await runCommand("xdg-open", [resolved]);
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
