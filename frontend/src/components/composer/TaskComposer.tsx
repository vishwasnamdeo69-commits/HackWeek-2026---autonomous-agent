import { FormEvent, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, Square, Trash2, Zap } from "lucide-react";
import { GlassCard } from "../common/GlassCard";
import { ExamplePrompts } from "./ExamplePrompts";

interface TaskComposerProps {
  isRunning: boolean;
  onRun: (prompt: string) => void;
  onStop: () => void;
  disabled?: boolean;
}

export function TaskComposer({ isRunning, onRun, onStop, disabled }: TaskComposerProps) {
  const [prompt, setPrompt] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isRunning) return;
    onRun(trimmed);
  };

  return (
    <section id="composer" className="mx-auto max-w-4xl px-6 pb-16">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.5 }}
      >
        <GlassCard raised className="p-2 sm:p-3">
          <form onSubmit={handleSubmit}>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Compare MacBook Air prices on Amazon and Flipkart..."
              rows={3}
              disabled={isRunning}
              className="w-full resize-none bg-transparent px-4 py-4 text-base text-ink placeholder:text-ink-faint focus:outline-none disabled:opacity-60"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-surface-border px-3 py-3">
              <span className="hidden font-mono text-xs text-ink-faint sm:inline">
                {prompt.length} characters
              </span>
              <div className="flex flex-1 items-center justify-end gap-2 sm:flex-none">
                <button
                  type="button"
                  onClick={() => setPrompt("")}
                  disabled={isRunning || !prompt}
                  className="btn-secondary !px-4 !py-2.5"
                >
                  <Trash2 size={14} />
                  Clear
                </button>
                {isRunning ? (
                  <button type="button" onClick={onStop} className="btn-secondary !border-amber/40 !text-amber !px-4 !py-2.5">
                    <Square size={14} />
                    Stop
                  </button>
                ) : (
                  <button type="submit" disabled={disabled || !prompt.trim()} className="btn-primary !px-5 !py-2.5">
                    {isRunning ? <Loader2 size={16} className="animate-spin" /> : <Zap size={16} />}
                    Run task
                  </button>
                )}
              </div>
            </div>
          </form>
        </GlassCard>

        <div className="mt-5">
          <ExamplePrompts onSelect={setPrompt} />
        </div>
      </motion.div>
    </section>
  );
}
