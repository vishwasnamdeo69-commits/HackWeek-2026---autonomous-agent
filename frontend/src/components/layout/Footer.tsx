import { Compass } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-surface-border py-12">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-6 text-center">
        <div className="flex items-center gap-2 text-ink-muted">
          <Compass size={16} />
          <span className="font-mono text-xs tracking-wide">BrowserPilot AI</span>
        </div>
        <p className="max-w-md text-sm text-ink-faint">
          Built for HackWeek 2026. Autonomous browser automation powered by a real
          Playwright agent — planning, execution, and reporting, end to end.
        </p>
        <div className="flex items-center gap-6 font-mono text-xs text-ink-faint">
          <span>MIT License</span>
          <span>·</span>
          <a href="#top" className="transition-colors hover:text-ink-muted">
            Back to top
          </a>
        </div>
      </div>
    </footer>
  );
}
