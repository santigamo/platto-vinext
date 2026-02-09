import { readFile } from "node:fs/promises";
import path from "node:path";

export async function loadPrompt(fileName: string): Promise<string> {
  const promptPath = path.join(process.cwd(), "prompts", fileName);
  return await readFile(promptPath, "utf8");
}
