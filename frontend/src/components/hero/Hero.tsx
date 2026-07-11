import { motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

export function Hero() {
  return (
    <section className="relative mx-auto max-w-7xl px-6 pb-20 pt-16 md:pt-24">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE }}
        className="mx-auto flex max-w-3xl flex-col items-center text-center"
      >
        <span className="chip mb-7">
          <Sparkles size={13} className="text-cyan" />
          HackWeek 2026 · Autonomous Browser Agent
        </span>

        <h1 className="text-balance text-4xl font-bold leading-[1.08] tracking-tight text-ink sm:text-5xl md:text-6xl">
          Automate the web
          <br />
          <span className="bg-gradient-to-r from-indigo-soft via-violet to-cyan bg-clip-text text-transparent">
            with AI
          </span>
        </h1>

        <p className="mt-6 max-w-xl text-balance text-base text-ink-muted md:text-lg">
          Describe any browser task and let the agent complete it autonomously — real
          planning, real navigation, real results, streamed to you live.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <a href="#composer" className="btn-primary">
            Try demo task
            <ArrowRight size={16} />
          </a>
          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="btn-secondary"
          >
            Documentation
          </a>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.15, ease: EASE }}
        className="mx-auto mt-16 grid max-w-3xl grid-cols-3 gap-3 text-center sm:gap-6"
      >
        {[
          { value: "8", label: "Browser actions supported" },
          { value: "Live", label: "Execution streaming" },
          { value: "3", label: "AI providers, one plan format" },
        ].map((stat) => (
          <div key={stat.label} className="glass-panel px-3 py-5">
            <div className="font-mono text-xl font-semibold text-ink md:text-2xl">{stat.value}</div>
            <div className="mt-1 text-[11px] uppercase tracking-wide text-ink-faint">{stat.label}</div>
          </div>
        ))}
      </motion.div>
    </section>
  );
}
