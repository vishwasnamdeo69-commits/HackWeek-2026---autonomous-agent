import { TaskRun } from "../types";

const runs = new Map<string, TaskRun>();
const stopFlags = new Set<string>();

export const taskStore = {
  create(run: TaskRun): void {
    runs.set(run.id, run);
  },

  update(id: string, patch: Partial<TaskRun>): TaskRun | undefined {
    const existing = runs.get(id);
    if (!existing) return undefined;
    const updated = { ...existing, ...patch };
    runs.set(id, updated);
    return updated;
  },

  get(id: string): TaskRun | undefined {
    return runs.get(id);
  },

  list(): TaskRun[] {
    return [...runs.values()].sort((a, b) => b.createdAt - a.createdAt);
  },

  requestStop(id: string): void {
    stopFlags.add(id);
  },

  isStopRequested(id: string): boolean {
    return stopFlags.has(id);
  },

  clearStop(id: string): void {
    stopFlags.delete(id);
  },
};
