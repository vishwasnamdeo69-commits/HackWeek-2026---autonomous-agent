import { env } from "../../config/env";
import { AIProvider, PlanGenerationMeta, ProviderVerifyResult, TaskPlan } from "../../types";
import { buildPlannerSystemPrompt, buildSummarizerPrompt, parseJsonResponse } from "./prompts";
import { normalizeRawPlan, RawPlan } from "./planNormalizer";
import { AIProviderError, classifyHttpError, fetchWithTimeout } from "./errors";
import { createLogger } from "../../utils/logger";

const logger = createLogger("ClaudeProvider");
const URL_ = "https://api.anthropic.com/v1/messages";
const PROVIDER = "claude";

interface ClaudeResponse {
  content?: { type: string; text?: string }[];
  usage?: { input_tokens?: number; output_tokens?: number };
}

async function callClaude(
  systemPrompt: string,
  userPrompt: string
): Promise<{ text: string; usage?: PlanGenerationMeta["tokenUsage"] }> {
  if (!env.claude.apiKey) {
    throw new AIProviderError("ANTHROPIC_API_KEY is not set", "no_key", PROVIDER);
  }

  const response = await fetchWithTimeout(
    URL_,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.claude.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: env.claude.model,
        max_tokens: 1500,
        temperature: 0.2,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    },
    env.ai.timeoutMs,
    PROVIDER
  );

  if (!response.ok) {
    const body = await response.text();
    const kind = classifyHttpError(response.status, body);
    throw new AIProviderError(`Anthropic API error ${response.status}: ${body.slice(0, 300)}`, kind, PROVIDER);
  }

  const data = (await response.json()) as ClaudeResponse;
  const text = (data?.content ?? [])
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("");
  if (!text) throw new AIProviderError("Anthropic API returned an empty response", "empty_response", PROVIDER);

  const usage = data.usage
    ? {
        input: data.usage.input_tokens,
        output: data.usage.output_tokens,
        total: (data.usage.input_tokens ?? 0) + (data.usage.output_tokens ?? 0),
      }
    : undefined;

  return { text, usage };
}

export const claudeProvider: AIProvider = {
  name: PROVIDER,

  async verify(): Promise<ProviderVerifyResult> {
    if (!env.claude.apiKey) return { ok: false, message: "No ANTHROPIC_API_KEY set" };
    try {
      await callClaude("Reply with the single word: ok", "ping");
      return { ok: true, message: "Claude connected successfully" };
    } catch (err) {
      if (err instanceof AIProviderError) {
        return { ok: false, message: `Claude API key invalid or unreachable (${err.kind}): ${err.message}` };
      }
      return { ok: false, message: `Claude verification failed: ${String(err)}` };
    }
  },

  async generatePlan(prompt: string): Promise<{ plan: TaskPlan; meta: PlanGenerationMeta }> {
    const startedAt = Date.now();
    logger.info("Planning with Claude...");
    try {
      const { text, usage } = await callClaude(buildPlannerSystemPrompt(), prompt);
      const planningMs = Date.now() - startedAt;
      logger.info(`Plan received from Claude in ${planningMs}ms`, usage ? { tokens: usage } : undefined);

      let parsed: RawPlan;
      try {
        parsed = parseJsonResponse<RawPlan>(text);
      } catch (err) {
        throw new AIProviderError(`Failed to parse Claude plan JSON: ${String(err)}`, "parse_error", PROVIDER);
      }

      const plan = normalizeRawPlan(parsed, true);
      return { plan, meta: { source: "ai", provider: PROVIDER, planningMs, tokenUsage: usage } };
    } catch (err) {
      const aiErr = err instanceof AIProviderError ? err : new AIProviderError(String(err), "unknown", PROVIDER);
      logger.error(`Claude planning failed (${aiErr.kind}): ${aiErr.message}`);
      throw aiErr;
    }
  },

  async summarize(input): Promise<{ text: string; meta: PlanGenerationMeta }> {
    const startedAt = Date.now();
    try {
      const { text, usage } = await callClaude(
        "You are a precise, factual summarization assistant.",
        buildSummarizerPrompt(input)
      );
      const planningMs = Date.now() - startedAt;
      return { text: text.trim(), meta: { source: "ai", provider: PROVIDER, planningMs, tokenUsage: usage } };
    } catch (err) {
      const aiErr = err instanceof AIProviderError ? err : new AIProviderError(String(err), "unknown", PROVIDER);
      logger.error(`Claude summarize failed (${aiErr.kind}): ${aiErr.message}`);
      throw aiErr;
    }
  },
};
