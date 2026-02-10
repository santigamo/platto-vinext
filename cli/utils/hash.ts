import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export async function buildImportKey(params: {
  imagePath: string;
  ocrProvider: string;
  promptVersion: string;
}): Promise<string> {
  const file = await readFile(params.imagePath);
  const hash = createHash("sha256");
  hash.update(file);
  hash.update("|");
  hash.update(params.ocrProvider);
  hash.update("|");
  hash.update(params.promptVersion);
  return hash.digest("hex");
}

export function hashText(value: string): string {
  const hash = createHash("sha256");
  hash.update(value);
  return hash.digest("hex");
}
