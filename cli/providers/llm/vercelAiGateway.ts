import { generateText } from "ai";

import type { LlmProvider } from "./types";

export const vercelAiGatewayLlmProvider: LlmProvider = {
  async chatJson(input) {
    console.log(`  [llm] calling ${input.model}...`);
    const start = Date.now();

    const { text, reasoningText, usage } = await generateText({
      model: input.model,
      temperature: 0,
      maxRetries: 2,
      abortSignal: AbortSignal.timeout(120_000),
      providerOptions: input.reasoningEffort
        ? { openai: { reasoningEffort: input.reasoningEffort } }
        : undefined,
      messages: [
        { role: "system", content: input.systemPrompt },
        { role: "user", content: input.userPrompt },
      ],
    });

    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    const tokens = usage
      ? `${usage.inputTokens}in/${usage.outputTokens}out`
      : "n/a";
    console.log(`  [llm] done in ${elapsed}s (${tokens})`);

    if (!text.trim()) {
      throw new Error(`LLM returned empty content [model=${input.model}]`);
    }

    return { text, reasoning: reasoningText || undefined };
  },
};
