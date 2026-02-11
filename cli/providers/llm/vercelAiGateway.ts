import { createGateway, generateText } from "ai";

import type { LlmProvider } from "./types";

export const vercelAiGatewayLlmProvider: LlmProvider = {
  async chatJson(input) {
    const gateway = createGateway({
      apiKey: input.apiKey,
    });

    console.log(`  [llm] calling ${input.model}...`);
    const start = Date.now();

    const { text, usage } = await generateText({
      model: gateway(input.model),
      temperature: 0,
      maxRetries: 2,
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

    return text;
  },
};
