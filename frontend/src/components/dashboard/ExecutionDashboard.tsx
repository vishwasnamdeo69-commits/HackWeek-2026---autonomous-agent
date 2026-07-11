import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Activity, CheckCircle2, Clock, Globe2, TrendingUp } from "lucide-react";
import { GlassCard } from "../common/GlassCard";
import { StatusBadge } from "../common/StatusBadge";
import { useTaskStore } from "../../store/useTaskStore";
import { formatDuration } from "../../utils/time";

function useLiveElapsed(startedAt: number | null, active: boolean) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!startedAt || !active) return;
    const interval = setInterval(() => setElapsed(Date.now() - startedAt), 250);
    return () => clearInterval(interval);
  }, [startedAt, active]);
  return elapsed;
}

export function ExecutionDashboard() {
  const { status, steps, browserState, startedAt, finishedAt, plan } = useTaskStore();

  const active = status === "planning" || status === "running" || status === "paused";
  const liveElapsed = useLiveElapsed(startedAt, active);
  const duration = finishedAt && startedAt ? finishedAt - startedAt : liveElapsed;

  const completed = steps.filter((s) => s.status === "completed").length;
  const failed = steps.filter((s) => s.status === "failed").length;
  const attempted = completed + failed;
  const successRate = attempted > 0 ? Math.round((completed / attempted) * 100) : 100;

  if (status === "idle") return null;

  const cards = [
    {
      icon: Activity,
      label: "Current status",
      value: <StatusBadge status={status} className="text-sm" />,
      accent: "text-indigo-soft",
    },
    {
      icon: Globe2,
      label: "Current website",
      value: (
        <span className="truncate font-mono text-sm text-ink" title={browserState?.url}>
          {browserState?.url ? new URL(browserState.url).hostname : "—"}
        </span>
      ),
      accent: "text-cyan",
    },
    {
      icon: Clock,
      label: "Execution time",
      value: <span className="font-mono text-sm text-ink">{formatDuration(duration)}</span>,
      accent: "text-violet",
    },
    {
      icon: CheckCircle2,
      label: "Steps completed",
      value: (
        <span className="font-mono text-sm text-ink">
          {completed}/{plan?.steps.length ?? steps.length}
        </span>
      ),
      accent: "text-emerald",
    },
    {
      icon: TrendingUp,
      label: "Success rate",
      value: <span className="font-mono text-sm text-ink">{successRate}%</span>,
      accent: "text-amber",
    },
  ];

  return (
    <section className="mx-auto max-w-7xl px-6 pb-10">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.05 }}
          >
            <GlassCard className="flex h-full flex-col gap-3 p-4">
              <card.icon size={16} className={card.accent} />
              <div>
                <div className="eyebrow mb-1">{card.label}</div>
                {card.value}
              </div>
            </GlassCard>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
