import type { OcrExtractInput } from "../providers/ocr";
import { resolveOcrProvider } from "../providers/ocr";

type OcrInput = OcrExtractInput & {
  provider: string;
};

export async function runOcr(input: OcrInput): Promise<string> {
  const provider = resolveOcrProvider(input.provider);
  return await provider.extractText({
    apiKey: input.apiKey,
    model: input.model,
    endpoint: input.endpoint,
    imagePath: input.imagePath,
  });
}
