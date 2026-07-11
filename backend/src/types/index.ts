/** ─────────────────────────────────────────────────────────
 *  Step primitives
 *  ───────────────────────────────────────────────────────── */

export type StepAction =
  | "navigate" // go to a URL
  | "search" // type into a search box + submit
  | "click" // click an element matching a description/selector
  | "type" // type text into an element
  | "select" // choose a dropdown option
  | "check" // toggle a checkbox
  | "scroll" // scroll the page / to an element
  | "wait" // wait for an element or fixed delay
  | "extract" // pull structured data off the current page
  | "back" // browser back navigation
  | "screenshot" // capture the current viewport
  | "summarize"; // ask the AI to summarize gathered content

export type StepStatus =
  | "pending"
  | "running"
  | "retrying"
  | "completed"
  | "failed"
  | "skipped";

export interface TaskStep {
  id: string;
  order: number;
  action: StepAction;
  /** Human-readable description shown in the live timeline, e.g. "Search Amazon for iPhone 15" */
  label: string;
  /** Free-form target: a URL, a natural-language element description, or a CSS selector hint */
  target?: string;
  /** Text to type / option to select / search query */
  value?: string;
  /** Site key used to look up known selector strategies (e.g. "amazon", "google", "github") */
  site?: string;
  /** What kind of data this extract step is looking for (e.g. "price", "title", "table") */
  extractionGoal?: string;
  status: StepStatus;
  attempts: number;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
  result?: unknown;
}

export interface TaskPlan {
  goal: string;
  steps: TaskStep[];
  /** true when the AI provider produced this plan; false when the deterministic fallback planner did */
  aiGenerated: boolean;
}

/** ─────────────────────────────────────────────────────────
 *  Execution / live events
 *  ───────────────────────────────────────────────────────── */

export type ExecutionEventType =
  | "plan_created"
  | "step_started"
  | "step_retrying"
  | "step_completed"
  | "step_failed"
  | "browser_state"
  | "log"
  | "captcha_detected"
  | "captcha_resolved"
  | "search_engine_fallback"
  | "task_completed"
  | "task_failed"
  | "task_stopped";

export interface CaptchaInfo {
  url: string;
  reason: string;
  detectedAt: number;
}

export interface ExecutionEvent {
  type: ExecutionEventType;
  taskId: string;
  timestamp: number;
  step?: TaskStep;
  message?: string;
  browserState?: BrowserState;
  captcha?: CaptchaInfo;
  data?: unknown;
}

export interface BrowserState {
  url: string;
  title: string;
  screenshotBase64?: string;
  loading: boolean;
}

/** ─────────────────────────────────────────────────────────
 *  Task run / results
 *  ───────────────────────────────────────────────────────── */

export type TaskStatus =
  | "planning"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "stopped";

export interface ExtractedItem {
  label: string;
  value: string;
  sourceUrl: string;
}

export interface TaskResult {
  summary: string;
  extracted: ExtractedItem[];
  comparisonTable?: {
    headers: string[];
    rows: string[][];
  };
  visitedUrls: string[];
  screenshots: string[]; // relative paths or data URLs of captured screenshots
}

export interface TaskRun {
  id: string;
  prompt: string;
  status: TaskStatus;
  plan?: TaskPlan;
  result?: TaskResult;
  error?: string;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
  durationMs?: number;
}

export interface TaskHistoryItem {
  id: string;
  prompt: string;
  status: TaskStatus;
  createdAt: number;
  durationMs?: number;
  visitedUrls: string[];
  summary?: string;
}

/** ─────────────────────────────────────────────────────────
 *  AI provider contract
 *  ───────────────────────────────────────────────────────── */

export interface PlanGenerationMeta {
  source: "ai" | "heuristic";
  provider?: string;
  planningMs?: number;
  tokenUsage?: { input?: number; output?: number; total?: number };
  fallbackReason?: string;
}

export interface ProviderVerifyResult {
  ok: boolean;
  message: string;
}

export interface AIProvider {
  name: string;
  generatePlan(prompt: string): Promise<{ plan: TaskPlan; meta: PlanGenerationMeta }>;
  summarize(input: {
    goal: string;
    extracted: ExtractedItem[];
    visitedUrls: string[];
  }): Promise<{ text: string; meta: PlanGenerationMeta }>;
  /** Lightweight connectivity/auth check run once at server startup. */
  verify(): Promise<ProviderVerifyResult>;
}

/** ─────────────────────────────────────────────────────────
 *  Browser action result
 *  ───────────────────────────────────────────────────────── */

export interface ActionResult {
  success: boolean;
  error?: string;
  extracted?: ExtractedItem[];
  comparisonRow?: string[];
  /** Present when a CAPTCHA/verification page was detected — execution should pause, not retry. */
  captcha?: { reason: string };
  /** Which concrete search engine actually served a general-web-search step (google/duckduckgo/bing). */
  engineUsed?: string;
  /** True when the step was a deliberate no-op — e.g. a "click first result" skipped because the site already redirected straight to the destination. */
  skipped?: boolean;
}

/**
 * Mutable state threaded through a single task run's steps. Lets a step
 * (e.g. a search that fell back from Google to DuckDuckGo) inform later
 * steps which site/engine is actually active, without every step needing
 * an explicit `site`.
 */
export interface ExecutionContext {
  activeSite?: string;
}
