import { useCallback, useEffect, useRef, useState } from "react";
import { AmbientBackdrop } from "./components/common/AmbientBackdrop";
import { Navbar } from "./components/layout/Navbar";
import { Footer } from "./components/layout/Footer";
import { Hero } from "./components/hero/Hero";
import { TaskComposer } from "./components/composer/TaskComposer";
import { ExecutionDashboard } from "./components/dashboard/ExecutionDashboard";
import { BrowserPreview } from "./components/preview/BrowserPreview";
import { CaptchaBanner } from "./components/preview/CaptchaBanner";
import { ExecutionTimeline } from "./components/timeline/ExecutionTimeline";
import { ResultsPanel } from "./components/results/ResultsPanel";
import { TaskHistory } from "./components/history/TaskHistory";
import { useTaskStore } from "./store/useTaskStore";
import { useTaskStream } from "./hooks/useTaskStream";
import { api } from "./utils/api";

const FINISHED_STATUSES = new Set(["completed", "failed", "stopped"]);

export default function App() {
  const { taskId, status, beginTask, reset } = useTaskStore();
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const lastStatus = useRef(status);

  useTaskStream(taskId);

  const isRunning = status === "planning" || status === "running" || status === "paused";
  const wasActive = status !== "idle";

  // Bump the history refresh key exactly once whenever a task transitions
  // into a finished state, so TaskHistory re-fetches the freshly saved entry.
  useEffect(() => {
    if (FINISHED_STATUSES.has(status) && !FINISHED_STATUSES.has(lastStatus.current)) {
      setHistoryRefreshKey((k) => k + 1);
    }
    lastStatus.current = status;
  }, [status]);

  const runTask = useCallback(
    async (prompt: string) => {
      setLaunchError(null);
      try {
        const run = await api.createTask(prompt);
        beginTask(run.id, prompt);
        requestAnimationFrame(() => {
          document.getElementById("composer")?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      } catch (err) {
        setLaunchError(err instanceof Error ? err.message : "Failed to start task. Is the backend running?");
      }
    },
    [beginTask]
  );

  const stopTask = useCallback(async () => {
    if (!taskId) return;
    await api.stopTask(taskId).catch(() => undefined);
  }, [taskId]);

  const handleReset = useCallback(() => {
    reset();
  }, [reset]);

  return (
    <div id="top" className="relative min-h-screen">
      <AmbientBackdrop />
      <Navbar />

      <main>
        <Hero />
        <TaskComposer isRunning={isRunning} onRun={runTask} onStop={stopTask} />

        {launchError && (
          <div className="mx-auto mb-8 max-w-4xl px-6">
            <div className="rounded-xl2 border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-300">
              {launchError}
            </div>
          </div>
        )}

        {wasActive && (
          <>
            <CaptchaBanner />
            <ExecutionDashboard />
            <BrowserPreview />
            <ExecutionTimeline />
            <ResultsPanel onReset={handleReset} />
          </>
        )}

        <TaskHistory onRerun={runTask} refreshKey={historyRefreshKey} />
      </main>

      <Footer />
    </div>
  );
}
