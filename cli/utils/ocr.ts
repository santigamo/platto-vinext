import { readFile } from "node:fs/promises";
import path from "node:path";

type OcrInput = {
  provider: string;
  apiKey: string;
  model: string;
  endpoint: string;
  imagePath: string;
};

export async function runOcr(input: OcrInput): Promise<string> {
  if (input.provider !== "mistral") {
    throw new Error(`Unsupported OCR provider: ${input.provider}`);
  }
  return await runMistralOcr(input);
}

async function runMistralOcr(input: OcrInput): Promise<string> {
  const imageBytes = await readFile(input.imagePath);
  const mimeType = inferMimeType(input.imagePath);
  const imageUrl = `data:${mimeType};base64,${imageBytes.toString("base64")}`;

  const response = await fetch(input.endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: input.model,
      document: {
        type: "image_url",
        image_url: imageUrl,
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `Mistral OCR failed (${response.status}): ${body.slice(0, 500)}`,
    );
  }

  const payload = (await response.json()) as unknown;
  const text = extractMistralText(payload);
  if (!text.trim()) {
    throw new Error("Mistral OCR returned no readable text");
  }
  return text.trim();
}

function inferMimeType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();
  switch (extension) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    default:
      return "application/octet-stream";
  }
}

function extractMistralText(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return "";
  }

  if ("text" in payload && typeof payload.text === "string") {
    return payload.text;
  }

  if ("pages" in payload && Array.isArray(payload.pages)) {
    return payload.pages
      .map((page) => {
        if (!page || typeof page !== "object") {
          return "";
        }
        if ("markdown" in page && typeof page.markdown === "string") {
          return page.markdown;
        }
        if ("text" in page && typeof page.text === "string") {
          return page.text;
        }
        return "";
      })
      .filter(Boolean)
      .join("\n\n");
  }

  return "";
}
