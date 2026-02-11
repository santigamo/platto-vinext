export type ChatJsonInput = {
  model: string;
  systemPrompt: string;
  userPrompt: string;
};

export interface LlmProvider {
  chatJson(input: ChatJsonInput): Promise<string>;
}
