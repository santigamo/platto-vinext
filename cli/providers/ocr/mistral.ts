import { readFile } from "node:fs/promises";
import path from "node:path";

import { Mistral } from "@mistralai/mistralai";

import type { OcrProvider } from "./types";

const MIME_TYPE_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
};

export const mistralOcrProvider: OcrProvider = {
  async extractText(input) {
    const imageBytes = await readFile(input.imagePath);
    const mimeType = inferMimeType(input.imagePath);
    const imageUrl = `data:${mimeType};base64,${imageBytes.toString("base64")}`;

    const client = new Mistral({ apiKey: input.apiKey });

    try {
      const response = await client.ocr.process({
        model: input.model,
        document: {
          type: "image_url",
          imageUrl,
        },
        // Keep response payload smaller; we only need extracted markdown text.
        includeImageBase64: false,
      });

      const text = extractMistralText(response.pages);
      if (!text.trim()) {
        throw new Error("Mistral OCR returned no readable text");
      }
      return text.trim();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Mistral OCR failed: ${message}`);
    }
  },
};

function inferMimeType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();
  return MIME_TYPE_BY_EXTENSION[extension] ?? "application/octet-stream";
}

function extractMistralText(
  pages: Array<{
    markdown: string;
  }>,
): string {
  return pages
    .map((page) => page.markdown)
    .filter((text) => text.length > 0)
    .join("\n\n");
}
