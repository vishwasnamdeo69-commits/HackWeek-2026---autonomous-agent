export type StepAction =
  | "navigate"
  | "search"
  | "click"
  | "type"
  | "select"
  | "check"
  | "scroll"
  | "wait"
  | "extract"
  | "back"
  | "screenshot"
  | "summarize";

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
  label: string;
  target?: string;
  value?: string;
  site?: string;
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
  aiGenerated: boolean;
}

export type ExecutionEventType =
  | "connected"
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

export interface BrowserState {
  url: string;
  title: string;
  screenshotBase64?: string;
  loading: boolean;
}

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

export type TaskStatus = "planning" | "running" | "paused" | "completed" | "failed" | "stopped";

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
  screenshots: string[];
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
