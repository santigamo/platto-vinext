import { spawn } from "node:child_process";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

import { parsePrepareImageArgs } from "./utils/io";

async function main() {
  const args = parsePrepareImageArgs(
    process.argv.slice(2).filter((a) => a !== "--"),
  );
  const inputPath = path.resolve(args.inputPath);
  const outputPath = path.resolve(args.outPath);

  if (inputPath === outputPath) {
    console.log(outputPath);
    return;
  }

  await mkdir(path.dirname(outputPath), { recursive: true });

  const ext = path.extname(inputPath).toLowerCase();
  if (ext === ".mp4" || ext === ".mov" || ext === ".m4v") {
    await ensureCommandExists("ffmpeg");
    await runCommand("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-ss",
      args.time,
      "-i",
      inputPath,
      "-frames:v",
      "1",
      "-q:v",
      "2",
      outputPath,
    ]);
    console.log(outputPath);
    return;
  }

  if (ext === ".heic" || ext === ".heif") {
    if (process.platform !== "darwin") {
      throw new Error(
        "HEIC conversion currently uses macOS `sips`. On non-macOS, convert to JPEG first (or we can add a cross-platform converter).",
      );
    }
    await ensureCommandExists("sips");
    await runCommand("sips", [
      "-s",
      "format",
      "jpeg",
      inputPath,
      "--out",
      outputPath,
    ]);
    console.log(outputPath);
    return;
  }

  const outputExt = path.extname(outputPath).toLowerCase();
  if (outputExt !== ext) {
    throw new Error(
      `Refusing to copy with extension change (${ext} -> ${outputExt}). Only MP4/MOV/M4V and HEIC/HEIF are converted to JPEG.`,
    );
  }

  // No conversion here; just copy to requested output path.
  await copyFile(inputPath, outputPath);
  console.log(outputPath);
}

async function ensureCommandExists(command: string): Promise<void> {
  try {
    if (process.platform === "win32") {
      await runCommand("where", [command]);
    } else {
      await runCommand("which", [command]);
    }
  } catch {
    throw new Error(
      `Missing required tool: ${command}. Install it and re-run.`,
    );
  }
}

function runCommand(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) => {
      reject(error);
    });
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      const message = stderr.trim() ? `: ${stderr.trim()}` : "";
      reject(new Error(`${command} exited with code ${code}${message}`));
    });
  });
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[prepare-image] ${message}`);
  process.exitCode = 1;
});
