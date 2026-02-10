import type { LlmProvider } from "./types";
import { vercelAiGatewayLlmProvider } from "./vercelAiGateway";

const LLM_PROVIDERS: Record<string, LlmProvider> = {
  vercel_ai_gateway: vercelAiGatewayLlmProvider,
};

export function resolveLlmProvider(name: string): LlmProvider {
  const provider = LLM_PROVIDERS[name];
  if (!provider) {
    throw new Error(`Unsupported LLM provider: ${name}`);
  }
  return provider;
}

export type { ChatJsonInput, LlmProvider } from "./types";
