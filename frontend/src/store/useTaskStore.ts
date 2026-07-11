import { create } from "zustand";
import {
  BrowserState,
  CaptchaInfo,
  ExecutionEvent,
  TaskPlan,
  TaskResult,
  TaskStatus,
  TaskStep,
} from "../types";

interface LogEntry {
  id: string;
  message: string;
  timestamp: number;
}

interface TaskStoreState {
  taskId: string | null;
  prompt: string;
  status: TaskStatus | "idle";
  plan: TaskPlan | null;
  steps: TaskStep[];
  browserState: BrowserState | null;
  result: TaskResult | null;
  error: string | null;
  logs: LogEntry[];
  startedAt: number | null;
  finishedAt: number | null;
  visitedCount: number;
  captcha: CaptchaInfo | null;

  beginTask: (taskId: string, prompt: string) => void;
  applyEvent: (event: ExecutionEvent) => void;
  reset: () => void;
}

const initialState = {
  taskId: null,
  prompt: "",
  status: "idle" as const,
  plan: null,
  steps: [],
  browserState: null,
  result: null,
  error: null,
  logs: [],
  startedAt: null,
  finishedAt: null,
  visitedCount: 0,
  captcha: null,
};

export const useTaskStore = create<TaskStoreState>((set, get) => ({
  ...initialState,

  beginTask: (taskId, prompt) =>
    set({
      ...initialState,
      taskId,
      prompt,
      status: "planning",
      startedAt: Date.now(),
    }),

  applyEvent: (event: ExecutionEvent) => {
    const pushLog = (message: string) => {
      const logs = [
        ...get().logs,
        { id: `${event.timestamp}-${Math.random().toString(36).slice(2, 7)}`, message, timestamp: event.timestamp },
      ].slice(-200);
      return logs;
    };

    switch (event.type) {
      case "plan_created": {
        const plan = event.data as TaskPlan;
        set({
          plan,
          steps: plan.steps,
          status: "running",
          logs: pushLog(event.message || `Plan created — ${plan.steps.length} steps`),
        });
        break;
      }

      case "step_started":
      case "step_retrying":
      case "step_completed":
      case "step_failed": {
        if (!event.step) break;
        const updated = event.step;
        set((s) => ({
          steps: s.steps.map((step) => (step.id === updated.id ? updated : step)),
          logs: pushLog(
            event.type === "step_failed"
              ? `✕ ${updated.label} — ${updated.error ?? "failed"}`
              : event.type === "step_retrying"
              ? `↻ Retrying: ${updated.label}`
              : event.type === "step_completed"
              ? `✓ ${updated.label}`
              : `→ ${updated.label}`
          ),
        }));
        break;
      }

      case "browser_state": {
        if (!event.browserState) break;
        set((s) => ({
          browserState: event.browserState!,
          visitedCount: s.visitedCount + (event.browserState!.url ? 1 : 0),
        }));
        break;
      }

      case "captcha_detected": {
        set({
          status: "paused",
          captcha: event.captcha || null,
          logs: pushLog(event.message || "CAPTCHA detected — manual verification required"),
        });
        break;
      }

      case "captcha_resolved": {
        set({
          status: "running",
          captcha: null,
          logs: pushLog(event.message || "Verification complete — resuming"),
        });
        break;
      }

      case "search_engine_fallback": {
        set({ logs: pushLog(event.message || "Switched search engine") });
        break;
      }

      case "log": {
        if (event.message) set({ logs: pushLog(event.message) });
        break;
      }

      case "task_completed": {
        set({
          status: "completed",
          result: event.data as TaskResult,
          finishedAt: event.timestamp,
          captcha: null,
          logs: pushLog("Task completed"),
        });
        break;
      }

      case "task_failed": {
        set({
          status: "failed",
          error: event.message || "Task failed",
          finishedAt: event.timestamp,
          captcha: null,
          logs: pushLog(`Task failed — ${event.message ?? "unknown error"}`),
        });
        break;
      }

      case "task_stopped": {
        set({ status: "stopped", finishedAt: event.timestamp, captcha: null, logs: pushLog("Task stopped by user") });
        break;
      }

      default:
        break;
    }
  },

  reset: () => set({ ...initialState }),
}));
