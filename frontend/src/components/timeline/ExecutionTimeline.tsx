import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { ListChecks, Sparkles, Terminal } from "lucide-react";
import { GlassCard } from "../common/GlassCard";
import { TimelineStep } from "./TimelineStep";
import { useTaskStore } from "../../store/useTaskStore";

export function ExecutionTimeline() {
  const { status, plan, steps, logs } = useTaskStore();
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [logs.length]);

  if (status === "idle") return null;

  return (
    <section id="timeline" className="mx-auto max-w-7xl px-6 pb-10">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <div className="mb-4 flex items-center gap-2">
            <ListChecks size={16} className="text-indigo-soft" />
            <h2 className="font-semibold text-ink">Execution timeline</h2>
          </div>

          <GlassCard className="p-6">
            {plan && (
              <div className="mb-6 flex items-start justify-between gap-3 border-b border-surface-border pb-4">
                <div>
                  <div className="eyebrow mb-1">Goal</div>
                  <p className="text-sm text-ink">{plan.goal}</p>
                </div>
                {plan.aiGenerated && (
                  <span className="chip shrink-0">
                    <Sparkles size={12} className="text-cyan" />
                    AI-planned
                  </span>
                )}
              </div>
            )}

            {steps.length === 0 ? (
              <p className="font-mono text-sm text-ink-faint">Waiting for the plan…</p>
            ) : (
              <div>
                {steps.map((step, i) => (
                  <TimelineStep key={step.id} step={step} index={i} isLast={i === steps.length - 1} />
                ))}
              </div>
            )}
          </GlassCard>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1 }}>
          <div className="mb-4 flex items-center gap-2">
            <Terminal size={16} className="text-emerald" />
            <h2 className="font-semibold text-ink">Live execution log</h2>
          </div>

          <GlassCard className="flex h-[420px] flex-col overflow-hidden p-0 lg:h-[calc(100%-2.5rem)]">
            <div ref={logRef} className="flex-1 overflow-y-auto px-4 py-4 font-mono text-xs leading-relaxed">
              {logs.length === 0 ? (
                <p className="text-ink-faint">$ waiting for output…</p>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="flex gap-2 py-0.5 text-ink-muted">
                    <span className="shrink-0 text-ink-faint">
                      {new Date(entry.timestamp).toLocaleTimeString(undefined, { hour12: false })}
                    </span>
                    <span className="break-words">{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </GlassCard>
        </motion.div>
      </div>
    </section>
  );
}
