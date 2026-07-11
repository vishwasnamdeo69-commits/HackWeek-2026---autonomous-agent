import { cn } from "../../utils/cn";
import { StepStatus, TaskStatus } from "../../types";

type Status = StepStatus | TaskStatus | "idle";

const STATUS_STYLES: Record<Status, { dot: string; text: string; label: string }> = {
  idle: { dot: "bg-ink-faint", text: "text-ink-faint", label: "Idle" },
  planning: { dot: "bg-cyan animate-pulse-glow", text: "text-cyan", label: "Planning" },
  pending: { dot: "bg-ink-faint", text: "text-ink-faint", label: "Pending" },
  running: { dot: "bg-indigo-soft animate-pulse-glow", text: "text-indigo-soft", label: "Running" },
  paused: { dot: "bg-amber animate-pulse-glow", text: "text-amber", label: "Paused" },
  retrying: { dot: "bg-amber animate-pulse-glow", text: "text-amber", label: "Retrying" },
  completed: { dot: "bg-emerald", text: "text-emerald", label: "Completed" },
  failed: { dot: "bg-rose-400", text: "text-rose-400", label: "Failed" },
  skipped: { dot: "bg-ink-faint", text: "text-ink-faint", label: "Skipped" },
  stopped: { dot: "bg-amber", text: "text-amber", label: "Stopped" },
};

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.idle;
  return (
    <span className={cn("inline-flex items-center gap-2 font-mono text-xs", style.text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      {style.label}
    </span>
  );
}
