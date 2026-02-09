type LlmInput = {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  systemPrompt: string;
  userPrompt: string;
};

export async function runLlm(input: LlmInput): Promise<string> {
  if (input.provider !== "vercel_ai_gateway") {
    throw new Error(`Unsupported LLM provider: ${input.provider}`);
  }
  return await runGatewayChatCompletion(input);
}

async function runGatewayChatCompletion(input: LlmInput): Promise<string> {
  const endpoint = `${input.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: input.model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: input.systemPrompt },
        { role: "user", content: input.userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `AI Gateway call failed (${response.status}): ${body.slice(0, 500)}`,
    );
  }

  const payload = (await response.json()) as unknown;
  const content = extractMessageContent(payload);
  if (!content.trim()) {
    throw new Error("LLM returned empty content");
  }
  return content;
}

function extractMessageContent(payload: unknown): string {
  if (!payload || typeof payload !== "object" || !("choices" in payload)) {
    return "";
  }
  const choices = payload.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return "";
  }
  const firstChoice = choices[0];
  if (!firstChoice || typeof firstChoice !== "object") {
    return "";
  }
  if (!("message" in firstChoice)) {
    return "";
  }
  const message = firstChoice.message;
  if (!message || typeof message !== "object" || !("content" in message)) {
    return "";
  }
  const content = message.content;
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (!part || typeof part !== "object") {
          return "";
        }
        if ("text" in part && typeof part.text === "string") {
          return part.text;
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}
