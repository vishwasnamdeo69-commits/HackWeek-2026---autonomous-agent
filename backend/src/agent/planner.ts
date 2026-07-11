import { PlanGenerationMeta, TaskPlan } from "../types";
import { getAIProvider } from "../services/ai";
import { buildHeuristicPlan } from "./heuristicPlanner";
import { sanitizePlan } from "./planSanitizer";
import { AIProviderError, describeFallbackReason } from "../services/ai/errors";
import { hasActiveProviderKey, env } from "../config/env";
import { createLogger } from "../utils/logger";

const logger = createLogger("Planner");

export interface PlanOutcome {
  plan: TaskPlan;
  meta: PlanGenerationMeta;
}

/**
 * Produces a TaskPlan for a natural-language prompt.
 *
 * Strategy:
 *  1. If the configured AI provider has an API key, ask it to plan.
 *  2. The heuristic planner is used ONLY for legitimate reasons: no key
 *     configured, the provider is unreachable, the request timed out, or a
 *     rate limit was hit. A misconfiguration (invalid key, bad JSON, etc.)
 *     is logged loudly as an error — it is not silently swallowed as if it
 *     were normal fallback behavior.
 *  3. Every plan (AI or heuristic) is passed through the sanitizer, which
 *     enforces direct-site routing as a final safety net.
 */
export async function createPlan(prompt: string): Promise<PlanOutcome> {
  if (!hasActiveProviderKey()) {
    logger.warn(`No API key configured for provider "${env.aiProvider}" — using heuristic planner.`);
    return finalize(buildHeuristicPlan(prompt), { source: "heuristic", fallbackReason: describeFallbackReason("no_key") });
  }

  try {
    const provider = getAIProvider();
    const { plan, meta } = await provider.generatePlan(prompt);
    if (!plan.steps.length) {
      logger.warn("AI provider returned an empty plan — using heuristic planner.");
      return finalize(buildHeuristicPlan(prompt), {
        source: "heuristic",
        fallbackReason: describeFallbackReason("empty_response"),
      });
    }
    return finalize(plan, meta);
  } catch (err) {
    const aiErr = err instanceof AIProviderError ? err : null;
    const reason = aiErr ? describeFallbackReason(aiErr.kind) : "unexpected planner error";

    if (
      aiErr &&
      (aiErr.kind === "invalid_key" || aiErr.kind === "request_rejected" || aiErr.kind === "unknown" || aiErr.kind === "parse_error")
    ) {
      // These are configuration/integration bugs, not "AI is temporarily
      // unavailable" — surface loudly so they get fixed, not just papered over.
      logger.error(`❌ AI planning failed due to a configuration problem (${aiErr.kind}): ${aiErr.message}`);
    } else {
      logger.warn(`AI planning unavailable (${reason}) — falling back to heuristic planner.`);
    }

    return finalize(buildHeuristicPlan(prompt), { source: "heuristic", fallbackReason: reason });
  }
}

function finalize(plan: TaskPlan, meta: PlanGenerationMeta): PlanOutcome {
  return { plan: sanitizePlan(plan), meta };
}
