import { env } from "../../config/env";
import { AIProvider } from "../../types";
import { geminiProvider } from "./geminiProvider";
import { openaiProvider } from "./openaiProvider";
import { claudeProvider } from "./claudeProvider";

const providers: Record<string, AIProvider> = {
  gemini: geminiProvider,
  openai: openaiProvider,
  claude: claudeProvider,
};

/** Returns the AIProvider selected by AI_PROVIDER (defaults to Gemini). */
export function getAIProvider(): AIProvider {
  return providers[env.aiProvider] ?? geminiProvider;
}

export * from "./prompts";
export * from "./planNormalizer";
