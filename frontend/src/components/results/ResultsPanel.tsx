import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { Download, ExternalLink, FileJson, FileText, RotateCcw, Sparkles } from "lucide-react";
import { GlassCard } from "../common/GlassCard";
import { ComparisonTable } from "./ComparisonTable";
import { useTaskStore } from "../../store/useTaskStore";
import { exportReport } from "../../utils/export";

export function ResultsPanel({ onReset }: { onReset: () => void }) {
  const { status, result, error, prompt, startedAt, finishedAt } = useTaskStore();

  if (status !== "completed" && status !== "failed" && status !== "stopped") return null;

  const durationMs = startedAt && finishedAt ? finishedAt - startedAt : undefined;

  return (
    <section id="results" className="mx-auto max-w-7xl px-6 pb-10">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-indigo-soft" />
          <h2 className="font-semibold text-ink">Results</h2>
        </div>
        <button type="button" onClick={onReset} className="btn-secondary !px-4 !py-2">
          <RotateCcw size={13} />
          New task
        </button>
      </div>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        {status === "failed" ? (
          <GlassCard className="border-rose-400/30 p-6">
            <p className="eyebrow mb-2 text-rose-400">Task failed</p>
            <p className="text-sm text-ink-muted">{error || "The agent could not complete this task."}</p>
          </GlassCard>
        ) : status === "stopped" ? (
          <GlassCard className="border-amber/30 p-6">
            <p className="eyebrow mb-2 text-amber">Task stopped</p>
            <p className="text-sm text-ink-muted">Execution was cancelled before completion.</p>
          </GlassCard>
        ) : (
          result && (
            <div className="space-y-5">
              <GlassCard raised className="p-6">
                <p className="eyebrow mb-3">Summary</p>
                <div className="prose-invert max-w-none text-sm leading-relaxed text-ink [&_a]:text-indigo-soft [&_strong]:text-ink [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mt-1">
                  <ReactMarkdown>{result.summary}</ReactMarkdown>
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-surface-border pt-4">
                  <button onClick={() => exportReport("md", prompt, result, durationMs)} className="chip" type="button">
                    <Download size={12} /> Markdown
                  </button>
                  <button onClick={() => exportReport("json", prompt, result, durationMs)} className="chip" type="button">
                    <FileJson size={12} /> JSON
                  </button>
                  <button onClick={() => exportReport("txt", prompt, result, durationMs)} className="chip" type="button">
                    <FileText size={12} /> TXT
                  </button>
                </div>
              </GlassCard>

              {result.comparisonTable && (
                <GlassCard className="p-6">
                  <p className="eyebrow mb-3">Comparison</p>
                  <ComparisonTable table={result.comparisonTable} />
                </GlassCard>
              )}

              {result.extracted.length > 0 && (
                <GlassCard className="p-6">
                  <p className="eyebrow mb-3">Extracted data</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {result.extracted.map((item, i) => (
                      <div key={i} className="rounded-xl2 border border-surface-border bg-white/[0.02] p-4">
                        <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">{item.label}</p>
                        <p className="mt-1.5 text-sm text-ink">{item.value}</p>
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 truncate font-mono text-[11px] text-ink-faint hover:text-cyan"
                        >
                          <ExternalLink size={10} className="shrink-0" />
                          <span className="truncate">{item.sourceUrl}</span>
                        </a>
                      </div>
                    ))}
                  </div>
                </GlassCard>
              )}

              {result.visitedUrls.length > 0 && (
                <GlassCard className="p-6">
                  <p className="eyebrow mb-3">Visited URLs</p>
                  <div className="flex flex-wrap gap-2">
                    {result.visitedUrls.map((url) => (
                      <a key={url} href={url} target="_blank" rel="noreferrer" className="chip">
                        <ExternalLink size={11} />
                        {new URL(url).hostname}
                      </a>
                    ))}
                  </div>
                </GlassCard>
              )}
            </div>
          )
        )}
      </motion.div>
    </section>
  );
}
