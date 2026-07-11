import { TaskHistoryItem, TaskRun } from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `Request to ${path} failed with ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  createTask(prompt: string): Promise<TaskRun> {
    return request<TaskRun>("/tasks", { method: "POST", body: JSON.stringify({ prompt }) });
  },

  getTask(id: string): Promise<TaskRun> {
    return request<TaskRun>(`/tasks/${id}`);
  },

  stopTask(id: string): Promise<{ ok: boolean }> {
    return request(`/tasks/${id}/stop`, { method: "POST" });
  },

  getHistory(query = ""): Promise<TaskHistoryItem[]> {
    const qs = query ? `?q=${encodeURIComponent(query)}` : "";
    return request<TaskHistoryItem[]>(`/history${qs}`);
  },

  deleteHistoryItem(id: string): Promise<{ ok: boolean }> {
    return request(`/history/${id}`, { method: "DELETE" });
  },

  streamUrl(id: string): string {
    return `${API_BASE}/api/tasks/${id}/stream`;
  },
};
