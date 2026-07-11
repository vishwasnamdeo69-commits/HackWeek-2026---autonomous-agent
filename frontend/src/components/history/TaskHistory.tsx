import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { History, Play, Search, Trash2 } from "lucide-react";
import { GlassCard } from "../common/GlassCard";
import { StatusBadge } from "../common/StatusBadge";
import { api } from "../../utils/api";
import { formatDuration, formatTimestamp } from "../../utils/time";
import { TaskHistoryItem } from "../../types";

export function TaskHistory({ onRerun, refreshKey }: { onRerun: (prompt: string) => void; refreshKey: number }) {
  const [items, setItems] = useState<TaskHistoryItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const load = (q: string) => {
    setLoading(true);
    api
      .getHistory(q)
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  useEffect(() => {
    const timeout = setTimeout(() => load(query), 300);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const handleDelete = async (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    await api.deleteHistoryItem(id).catch(() => load(query));
  };

  return (
    <section id="history" className="mx-auto max-w-7xl px-6 pb-20">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History size={16} className="text-violet" />
          <h2 className="font-semibold text-ink">Task history</h2>
        </div>
        <div className="relative">
          <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search past tasks..."
            className="w-56 rounded-full border border-surface-border bg-white/[0.02] py-2 pl-8 pr-3 text-xs text-ink placeholder:text-ink-faint focus:outline-none focus:border-white/20"
          />
        </div>
      </div>

      <GlassCard className="divide-y divide-surface-border p-0">
        {loading ? (
          <p className="p-6 font-mono text-xs text-ink-faint">Loading history…</p>
        ) : items.length === 0 ? (
          <p className="p-6 font-mono text-xs text-ink-faint">
            {query ? `No tasks matching "${query}"` : "No tasks run yet — try one above."}
          </p>
        ) : (
          items.map((item, i) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.3) }}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink">{item.prompt}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-ink-faint">
                  <StatusBadge status={item.status} />
                  <span className="font-mono">{formatTimestamp(item.createdAt)}</span>
                  <span className="font-mono">{formatDuration(item.durationMs)}</span>
                  <span className="font-mono">{item.visitedUrls.length} page(s)</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRerun(item.prompt)}
                  className="btn-secondary !px-3 !py-2"
                  aria-label={`Re-run: ${item.prompt}`}
                >
                  <Play size={12} />
                  Re-run
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="btn-secondary !border-rose-400/30 !px-3 !py-2 !text-rose-400 hover:!border-rose-400/50"
                  aria-label={`Delete: ${item.prompt}`}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </motion.div>
          ))
        )}
      </GlassCard>
    </section>
  );
}
