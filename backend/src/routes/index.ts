import { Router } from "express";
import { taskRouter } from "./taskRoutes";
import { historyRouter } from "./historyRoutes";
import { env } from "../config/env";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.json({ ok: true, provider: env.aiProvider, headless: env.browser.headless });
});

apiRouter.use("/tasks", taskRouter);
apiRouter.use("/history", historyRouter);
