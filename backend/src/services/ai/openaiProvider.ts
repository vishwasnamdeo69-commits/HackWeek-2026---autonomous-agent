import { env } from "../../config/env";
import { AIProvider, PlanGenerationMeta, ProviderVerifyResult, TaskPlan } from "../../types";
import { buildPlannerSystemPrompt, buildSummarizerPrompt, parseJsonResponse } from "./prompts";
import { normalizeRawPlan, RawPlan } from "./planNormalizer";
import { AIProviderError, classifyHttpError, fetchWithTimeout } from "./errors";
import { createLogger } from "../../utils/logger";

const logger = createLogger("OpenAIProvider");
const URL_ = "https://api.openai.com/v1/chat/completions";
const PROVIDER = "openai";

interface OpenAIResponse {
  choices?: { message?: { content?: string } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
}

async function callOpenAI(
  systemPrompt: string,
  userPrompt: string,
  jsonMode: boolean
): Promise<{ text: string; usage?: PlanGenerationMeta["tokenUsage"] }> {
  if (!env.openai.apiKey) {
    throw new AIProviderError("OPENAI_API_KEY is not set", "no_key", PROVIDER);
  }

  const response = await fetchWithTimeout(
    URL_,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.openai.apiKey}`,
      },
      body: JSON.stringify({
        model: env.openai.model,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
    },
    env.ai.timeoutMs,
    PROVIDER
  );

  if (!response.ok) {
    const body = await response.text();
    const kind = classifyHttpError(response.status, body);
    throw new AIProviderError(`OpenAI API error ${response.status}: ${body.slice(0, 300)}`, kind, PROVIDER);
  }

  const data = (await response.json()) as OpenAIResponse;
  const text = data?.choices?.[0]?.message?.content ?? "";
  if (!text) throw new AIProviderError("OpenAI API returned an empty response", "empty_response", PROVIDER);

  const usage = data.usage
    ? { input: data.usage.prompt_tokens, output: data.usage.completion_tokens, total: data.usage.total_tokens }
    : undefined;

  return { text, usage };
}

export const openaiProvider: AIProvider = {
  name: PROVIDER,

  async verify(): Promise<ProviderVerifyResult> {
    if (!env.openai.apiKey) return { ok: false, message: "No OPENAI_API_KEY set" };
    try {
      await callOpenAI("Reply with the single word: ok", "ping", false);
      return { ok: true, message: "OpenAI connected successfully" };
    } catch (err) {
      if (err instanceof AIProviderError) {
        return { ok: false, message: `OpenAI API key invalid or unreachable (${err.kind}): ${err.message}` };
      }
      return { ok: false, message: `OpenAI verification failed: ${String(err)}` };
    }
  },

  async generatePlan(prompt: string): Promise<{ plan: TaskPlan; meta: PlanGenerationMeta }> {
    const startedAt = Date.now();
    logger.info("Planning with OpenAI...");
    try {
      const { text, usage } = await callOpenAI(buildPlannerSystemPrompt(), prompt, true);
      const planningMs = Date.now() - startedAt;
      logger.info(`Plan received from OpenAI in ${planningMs}ms`, usage ? { tokens: usage } : undefined);

      let parsed: RawPlan;
      try {
        parsed = parseJsonResponse<RawPlan>(text);
      } catch (err) {
        throw new AIProviderError(`Failed to parse OpenAI plan JSON: ${String(err)}`, "parse_error", PROVIDER);
      }

      const plan = normalizeRawPlan(parsed, true);
      return { plan, meta: { source: "ai", provider: PROVIDER, planningMs, tokenUsage: usage } };
    } catch (err) {
      const aiErr = err instanceof AIProviderError ? err : new AIProviderError(String(err), "unknown", PROVIDER);
      logger.error(`OpenAI planning failed (${aiErr.kind}): ${aiErr.message}`);
      throw aiErr;
    }
  },

  async summarize(input): Promise<{ text: string; meta: PlanGenerationMeta }> {
    const startedAt = Date.now();
    try {
      const { text, usage } = await callOpenAI(
        "You are a precise, factual summarization assistant.",
        buildSummarizerPrompt(input),
        false
      );
      const planningMs = Date.now() - startedAt;
      return { text: text.trim(), meta: { source: "ai", provider: PROVIDER, planningMs, tokenUsage: usage } };
    } catch (err) {
      const aiErr = err instanceof AIProviderError ? err : new AIProviderError(String(err), "unknown", PROVIDER);
      logger.error(`OpenAI summarize failed (${aiErr.kind}): ${aiErr.message}`);
      throw aiErr;
    }
  },
};
