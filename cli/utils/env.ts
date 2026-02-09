import { config as loadDotenv } from "dotenv";

type NutriPlanEnv = {
  CONVEX_URL?: string;
  NUTRIPLAN_TZ: string;
  OCR_PROVIDER: string;
  MISTRAL_API_KEY?: string;
  MISTRAL_OCR_MODEL: string;
  MISTRAL_OCR_BASE_URL: string;
  LLM_PROVIDER: string;
  AI_GATEWAY_API_KEY?: string;
  AI_GATEWAY_BASE_URL: string;
  LLM_MODEL: string;
};

loadDotenv({ path: ".env.local" });
loadDotenv();

export function loadEnv(): NutriPlanEnv {
  return {
    CONVEX_URL: process.env.CONVEX_URL,
    NUTRIPLAN_TZ: process.env.NUTRIPLAN_TZ ?? "Europe/Madrid",
    OCR_PROVIDER: process.env.OCR_PROVIDER ?? "mistral",
    MISTRAL_API_KEY: process.env.MISTRAL_API_KEY,
    MISTRAL_OCR_MODEL: process.env.MISTRAL_OCR_MODEL ?? "mistral-ocr-latest",
    MISTRAL_OCR_BASE_URL:
      process.env.MISTRAL_OCR_BASE_URL ?? "https://api.mistral.ai/v1/ocr",
    LLM_PROVIDER: process.env.LLM_PROVIDER ?? "vercel_ai_gateway",
    AI_GATEWAY_API_KEY: process.env.AI_GATEWAY_API_KEY,
    AI_GATEWAY_BASE_URL:
      process.env.AI_GATEWAY_BASE_URL ?? "https://ai-gateway.vercel.sh/v1",
    LLM_MODEL: process.env.LLM_MODEL ?? "gemini-2.0-flash",
  };
}

export function requireEnv(value: string | undefined, key: string): string {
  if (!value) {
    throw new Error(`Missing required env var: ${key}`);
  }
  return value;
}
