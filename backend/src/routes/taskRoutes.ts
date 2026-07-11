import { Router, Request, Response } from "express";
import { startTask } from "../agent/executionEngine";
import { taskEventBus } from "../agent/eventBus";
import { taskStore } from "../services/taskStore";
import { createLogger } from "../utils/logger";

const logger = createLogger("TaskRoutes");
export const taskRouter = Router();

/** POST /api/tasks — starts a new autonomous task run. */
taskRouter.post("/", (req: Request, res: Response) => {
  const prompt = (req.body?.prompt || "").toString().trim();
  if (!prompt) {
    return res.status(400).json({ error: "Field 'prompt' is required" });
  }
  const run = startTask(prompt);
  res.status(201).json(run);
});

/** GET /api/tasks — lists recent task runs held in memory (active + recently finished). */
taskRouter.get("/", (_req: Request, res: Response) => {
  res.json(taskStore.list());
});

/** GET /api/tasks/:id — current status/result snapshot of a task run. */
taskRouter.get("/:id", (req: Request, res: Response) => {
  const run = taskStore.get(req.params.id);
  if (!run) return res.status(404).json({ error: "Task not found" });
  res.json(run);
});

/** POST /api/tasks/:id/stop — requests cooperative cancellation of a running task. */
taskRouter.post("/:id/stop", (req: Request, res: Response) => {
  const run = taskStore.get(req.params.id);
  if (!run) return res.status(404).json({ error: "Task not found" });
  taskStore.requestStop(req.params.id);
  res.json({ ok: true });
});

/** GET /api/tasks/:id/stream — Server-Sent Events feed of live execution events. */
taskRouter.get("/:id/stream", (req: Request, res: Response) => {
  const { id } = req.params;
  const run = taskStore.get(id);
  if (!run) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();

  const send = (event: unknown) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  send({ type: "connected", taskId: id, timestamp: Date.now() });

  const unsubscribe = taskEventBus.subscribe(id, (event) => {
    send(event);
    if (event.type === "task_completed" || event.type === "task_failed" || event.type === "task_stopped") {
      res.end();
    }
  });

  const heartbeat = setInterval(() => res.write(": ping\n\n"), 15000);

  req.on("close", () => {
    clearInterval(heartbeat);
    unsubscribe();
    logger.debug(`SSE client disconnected for task ${id}`);
  });
});
