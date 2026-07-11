import { newId } from "../../utils/id";
import { StepAction, TaskPlan, TaskStep } from "../../types";
import { env } from "../../config/env";

export interface RawPlanStep {
  action: string;
  label: string;
  target?: string;
  value?: string;
  site?: string;
  extractionGoal?: string;
}

export interface RawPlan {
  goal: string;
  steps: RawPlanStep[];
}

const VALID_ACTIONS: StepAction[] = [
  "navigate",
  "search",
  "click",
  "type",
  "select",
  "check",
  "scroll",
  "wait",
  "extract",
  "back",
  "screenshot",
  "summarize",
];

function coerceAction(action: string): StepAction {
  const normalized = action.trim().toLowerCase() as StepAction;
  return VALID_ACTIONS.includes(normalized) ? normalized : "click";
}

/** Converts an unvalidated AI JSON plan into a safe, fully-typed TaskPlan. */
export function normalizeRawPlan(raw: RawPlan, aiGenerated: boolean): TaskPlan {
  const cappedSteps = (raw.steps || []).slice(0, env.execution.maxPlanSteps);

  const steps: TaskStep[] = cappedSteps.map((s, index) => ({
    id: newId("step"),
    order: index,
    action: coerceAction(s.action),
    label: s.label?.trim() || `Step ${index + 1}`,
    target: s.target?.trim(),
    value: s.value?.trim(),
    site: s.site?.trim().toLowerCase(),
    extractionGoal: s.extractionGoal?.trim(),
    status: "pending",
    attempts: 0,
  }));

  return {
    goal: raw.goal?.trim() || "Complete the requested browser task",
    steps,
    aiGenerated,
  };
}
