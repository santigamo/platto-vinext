import { mistralOcrProvider } from "./mistral";
import type { OcrProvider } from "./types";

const OCR_PROVIDERS: Record<string, OcrProvider> = {
  mistral: mistralOcrProvider,
};

export function resolveOcrProvider(name: string): OcrProvider {
  const provider = OCR_PROVIDERS[name];
  if (!provider) {
    throw new Error(`Unsupported OCR provider: ${name}`);
  }
  return provider;
}

export type { OcrExtractInput, OcrProvider } from "./types";
