import { Router, Request, Response } from "express";
import { historyStore } from "../services/historyStore";

export const historyRouter = Router();

/** GET /api/history?q=search — lists (optionally filtered) persisted task history. */
historyRouter.get("/", (req: Request, res: Response) => {
  const q = (req.query.q as string) || "";
  res.json(q ? historyStore.search(q) : historyStore.list());
});

/** DELETE /api/history/:id — removes a single history entry. */
historyRouter.delete("/:id", (req: Request, res: Response) => {
  historyStore.remove(req.params.id);
  res.json({ ok: true });
});
