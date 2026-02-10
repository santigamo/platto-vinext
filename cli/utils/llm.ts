import { resolveLlmProvider } from "../providers/llm";

type LlmInput = {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  systemPrompt: string;
  userPrompt: string;
};

export async function runLlm(input: LlmInput): Promise<string> {
  const provider = resolveLlmProvider(input.provider);
  return await provider.chatJson({
    apiKey: input.apiKey,
    model: input.model,
    baseUrl: input.baseUrl,
    systemPrompt: input.systemPrompt,
    userPrompt: input.userPrompt,
  });
}
