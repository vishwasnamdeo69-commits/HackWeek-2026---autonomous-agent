import { AnimatePresence, motion } from "framer-motion";
import { Lock, MonitorPlay } from "lucide-react";
import { GlassCard } from "../common/GlassCard";
import { useTaskStore } from "../../store/useTaskStore";

export function BrowserPreview() {
  const { status, browserState } = useTaskStore();

  if (status === "idle") return null;

  const active = status === "planning" || status === "running";

  return (
    <section className="mx-auto max-w-7xl px-6 pb-10">
      <div className="mb-4 flex items-center gap-2">
        <MonitorPlay size={16} className="text-cyan" />
        <h2 className="font-semibold text-ink">Browser preview</h2>
        {active && (
          <span className="flex items-center gap-1.5 font-mono text-[11px] text-emerald">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald animate-pulse-glow" />
            live
          </span>
        )}
      </div>

      <GlassCard raised className="overflow-hidden p-0">
        {/* window chrome */}
        <div className="flex items-center gap-3 border-b border-surface-border bg-white/[0.02] px-4 py-3">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald/70" />
          </div>
          <div className="flex flex-1 items-center gap-2 rounded-full border border-surface-border bg-black/20 px-3 py-1.5">
            <Lock size={11} className="shrink-0 text-ink-faint" />
            <span className="truncate font-mono text-xs text-ink-muted">
              {browserState?.url || "about:blank"}
            </span>
          </div>
        </div>

        {/* viewport */}
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface">
          <AnimatePresence mode="wait">
            {browserState?.screenshotBase64 ? (
              <motion.img
                key={browserState.screenshotBase64.slice(-24)}
                src={browserState.screenshotBase64}
                alt={browserState.title || "Live browser screenshot"}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-ink-faint">
                <MonitorPlay size={28} className="opacity-40" />
                <p className="font-mono text-xs">Waiting for the agent to launch the browser…</p>
              </div>
            )}
          </AnimatePresence>

          {active && (
            <span className="absolute bottom-5 right-5 flex h-4 w-4">
              <span className="absolute inline-flex h-full w-full animate-cursor-ping rounded-full bg-indigo-soft" />
              <span className="relative inline-flex h-4 w-4 rounded-full bg-indigo-soft shadow-glow" />
            </span>
          )}
        </div>

        {browserState?.title && (
          <div className="border-t border-surface-border px-4 py-2.5 font-mono text-xs text-ink-faint">
            {browserState.title}
          </div>
        )}
      </GlassCard>
    </section>
  );
}
