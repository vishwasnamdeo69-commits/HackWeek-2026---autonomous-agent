import { TaskPlan, TaskStep } from "../types";
import { detectMentionedSite } from "../browser/siteRegistry";

const SEARCH_ENGINE_URL_PATTERN = /google\.[^/]+(\/search)?|bing\.com|duckduckgo\.com/i;

/**
 * Defensive post-processing applied after every plan (AI-generated or
 * heuristic): if a step still routes through a search engine but its own
 * label/value clearly names one of our known direct-navigation sites, the
 * step is rewritten to go there directly. This guarantees Problem 3's
 * "avoid unnecessary Google usage" rule holds even if the AI provider
 * doesn't perfectly follow the system prompt.
 */
export function sanitizePlan(plan: TaskPlan): TaskPlan {
  return { ...plan, steps: plan.steps.map(rewriteStepIfNeeded) };
}

function rewriteStepIfNeeded(step: TaskStep): TaskStep {
  if (step.action !== "navigate" || !step.target) return step;
  if (!SEARCH_ENGINE_URL_PATTERN.test(step.target)) return step;

  const mentioned = detectMentionedSite(`${step.label} ${step.value ?? ""} ${step.target}`);
  if (!mentioned) return step;

  return { ...step, target: mentioned.homeUrl, site: mentioned.key };
}
