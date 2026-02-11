export type ChatJsonInput = {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  reasoningEffort?: "low" | "medium" | "high";
};

export type ChatJsonOutput = {
  text: string;
  reasoning?: string;
};

export interface LlmProvider {
  chatJson(input: ChatJsonInput): Promise<ChatJsonOutput>;
}
