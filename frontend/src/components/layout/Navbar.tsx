import { Compass, Github, Settings2 } from "lucide-react";

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-surface-border bg-void/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <a href="#top" className="flex items-center gap-2.5 group">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo to-violet shadow-glow transition-transform group-hover:scale-105">
            <Compass className="text-white" size={18} strokeWidth={2.25} />
          </span>
          <span className="font-semibold tracking-tight text-ink">
            BrowserPilot <span className="text-ink-muted font-normal">AI</span>
          </span>
        </a>

        <nav className="hidden items-center gap-8 text-sm text-ink-muted md:flex">
          <a href="#composer" className="transition-colors hover:text-ink">
            Run a task
          </a>
          <a href="#timeline" className="transition-colors hover:text-ink">
            Execution
          </a>
          <a href="#history" className="transition-colors hover:text-ink">
            History
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="chip"
            aria-label="View source on GitHub"
          >
            <Github size={14} />
            GitHub
          </a>
          <button type="button" className="chip" aria-label="Settings">
            <Settings2 size={14} />
            Settings
          </button>
        </div>
      </div>
    </header>
  );
}
