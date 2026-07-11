import { motion } from "framer-motion";
import { Check, Loader2, RotateCw, X } from "lucide-react";
import { TaskStep } from "../../types";
import { cn } from "../../utils/cn";

const ACTION_ICON: Record<string, string> = {
  navigate: "→",
  search: "⌕",
  click: "⊙",
  type: "⌨",
  select: "▾",
  check: "☑",
  scroll: "↕",
  wait: "…",
  extract: "⇩",
  back: "←",
  screenshot: "▣",
  summarize: "Σ",
};

const NODE_STYLES: Record<TaskStep["status"], string> = {
  pending: "border-surface-border bg-surface text-ink-faint",
  running: "border-indigo-soft bg-indigo/20 text-indigo-soft shadow-glow",
  retrying: "border-amber bg-amber/10 text-amber",
  completed: "border-emerald/50 bg-emerald/10 text-emerald",
  failed: "border-rose-400/50 bg-rose-400/10 text-rose-400",
  skipped: "border-surface-border bg-surface text-ink-faint",
};

export function TimelineStep({ step, index, isLast }: { step: TaskStep; index: number; isLast: boolean }) {
  return (
    <div className="relative flex gap-4 pb-7 last:pb-0">
      {!isLast && (
        <span className="absolute left-[15px] top-8 h-[calc(100%-1.5rem)] w-px bg-gradient-to-b from-surface-border to-transparent" />
      )}

      <div className="relative z-10 shrink-0">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25 }}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full border font-mono text-[13px] transition-colors duration-300",
            NODE_STYLES[step.status]
          )}
        >
          {step.status === "running" ? (
            <Loader2 size={14} className="animate-spin" />
          ) : step.status === "retrying" ? (
            <RotateCw size={13} className="animate-spin" />
          ) : step.status === "completed" ? (
            <Check size={14} />
          ) : step.status === "failed" ? (
            <X size={14} />
          ) : (
            ACTION_ICON[step.action] || index + 1
          )}
        </motion.div>
      </div>

      <div className="min-w-0 flex-1 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            {step.action}
          </span>
          {step.site && step.site !== "generic" && (
            <span className="rounded-full border border-surface-border px-2 py-0.5 font-mono text-[10px] text-ink-faint">
              {step.site}
            </span>
          )}
          {step.attempts > 1 && (
            <span className="font-mono text-[10px] text-amber">×{step.attempts}</span>
          )}
        </div>
        <p
          className={cn(
            "mt-1 text-sm",
            step.status === "failed" ? "text-rose-300" : step.status === "pending" ? "text-ink-faint" : "text-ink"
          )}
        >
          {step.label}
        </p>
        {step.error && step.status === "failed" && (
          <p className="mt-1 font-mono text-xs text-rose-400/80">{step.error}</p>
        )}
      </div>
    </div>
  );
}
