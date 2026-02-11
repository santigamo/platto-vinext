import { createGateway, generateText } from "ai";

import type { LlmProvider } from "./types";

export const vercelAiGatewayLlmProvider: LlmProvider = {
  async chatJson(input) {
    const gateway = createGateway({
      apiKey: input.apiKey,
    });

    const { text } = await generateText({
      model: gateway(input.model),
      temperature: 0,
      maxRetries: 2,
      messages: [
        { role: "system", content: input.systemPrompt },
        { role: "user", content: input.userPrompt },
      ],
    });

    if (!text.trim()) {
      throw new Error(`LLM returned empty content [model=${input.model}]`);
    }

    return text;
  },
};
