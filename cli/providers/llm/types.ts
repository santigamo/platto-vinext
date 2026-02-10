export type ChatJsonInput = {
  apiKey: string;
  model: string;
  baseUrl: string;
  systemPrompt: string;
  userPrompt: string;
};

export interface LlmProvider {
  chatJson(input: ChatJsonInput): Promise<string>;
}
