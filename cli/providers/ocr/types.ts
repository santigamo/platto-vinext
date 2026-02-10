export type OcrExtractInput = {
  apiKey: string;
  model: string;
  endpoint: string;
  imagePath: string;
};

export interface OcrProvider {
  extractText(input: OcrExtractInput): Promise<string>;
}
