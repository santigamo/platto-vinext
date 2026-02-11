import { resolveLlmProvider } from "../providers/llm";
import type { ChatJsonOutput } from "../providers/llm/types";

type LlmInput = {
  provider: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  reasoningEffort?: "low" | "medium" | "high";
};

export async function runLlm(input: LlmInput): Promise<ChatJsonOutput> {
  const provider = resolveLlmProvider(input.provider);
  return await provider.chatJson({
    model: input.model,
    systemPrompt: input.systemPrompt,
    userPrompt: input.userPrompt,
    reasoningEffort: input.reasoningEffort,
  });
}
