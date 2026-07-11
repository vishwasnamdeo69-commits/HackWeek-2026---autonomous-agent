import { AnimatePresence, motion } from "framer-motion";
import { ShieldAlert } from "lucide-react";
import { useTaskStore } from "../../store/useTaskStore";

export function CaptchaBanner() {
  const { status, captcha } = useTaskStore();

  return (
    <AnimatePresence>
      {status === "paused" && (
        <motion.div
          initial={{ opacity: 0, y: -8, height: 0 }}
          animate={{ opacity: 1, y: 0, height: "auto" }}
          exit={{ opacity: 0, y: -8, height: 0 }}
          transition={{ duration: 0.25 }}
          className="mx-auto mb-8 max-w-4xl px-6"
        >
          <div className="flex items-start gap-3 rounded-xl2 border border-amber/40 bg-amber/10 px-4 py-4">
            <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-amber">Manual verification required</p>
              <p className="mt-1 text-sm text-ink-muted">
                BrowserPilot has paused — a CAPTCHA or human-verification page was detected. If
                the backend is running in headed mode (<code className="font-mono text-ink-faint">BROWSER_HEADLESS=false</code>),
                complete the check in the real Chromium window; execution resumes automatically
                the moment it clears. No steps are re-run and no browser state is lost.
              </p>
              {captcha?.reason && (
                <p className="mt-2 font-mono text-[11px] text-ink-faint">Detected: {captcha.reason}</p>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
