import { readFile } from "node:fs/promises";
import path from "node:path";

import { hashText } from "./hash";

export async function loadPrompt(fileName: string): Promise<string> {
  const promptPath = resolvePromptPath(fileName);
  return await readFile(promptPath, "utf8");
}

export async function loadVersionedPrompt(
  promptName: string,
  version: string,
): Promise<{
  fileName: string;
  prompt: string;
  hash: string;
}> {
  const fileName = `${promptName}.${version}.txt`;
  const promptPath = resolvePromptPath(fileName);

  try {
    const prompt = await readFile(promptPath, "utf8");
    return {
      fileName,
      prompt,
      hash: hashText(prompt),
    };
  } catch (error) {
    if (isMissingFileError(error)) {
      throw new Error(
        `Prompt file not found for --prompt-version ${version}: prompts/${fileName}`,
      );
    }
    throw error;
  }
}

function resolvePromptPath(fileName: string): string {
  return path.join(process.cwd(), "prompts", fileName);
}

function isMissingFileError(error: unknown): error is NodeJS.ErrnoException {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
