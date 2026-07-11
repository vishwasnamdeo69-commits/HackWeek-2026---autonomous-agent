import fs from "fs";
import path from "path";
import { TaskHistoryItem } from "../types";
import { createLogger } from "../utils/logger";

const logger = createLogger("HistoryStore");

const DATA_DIR = path.resolve(process.cwd(), "data");
const FILE_PATH = path.join(DATA_DIR, "history.json");

function ensureFile(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FILE_PATH)) fs.writeFileSync(FILE_PATH, "[]", "utf-8");
}

function readAll(): TaskHistoryItem[] {
  ensureFile();
  try {
    const raw = fs.readFileSync(FILE_PATH, "utf-8");
    return JSON.parse(raw) as TaskHistoryItem[];
  } catch (err) {
    logger.error("Failed to read history file, resetting it", err);
    fs.writeFileSync(FILE_PATH, "[]", "utf-8");
    return [];
  }
}

function writeAll(items: TaskHistoryItem[]): void {
  ensureFile();
  fs.writeFileSync(FILE_PATH, JSON.stringify(items, null, 2), "utf-8");
}

export const historyStore = {
  list(): TaskHistoryItem[] {
    return readAll().sort((a, b) => b.createdAt - a.createdAt);
  },

  add(item: TaskHistoryItem): void {
    const items = readAll();
    items.unshift(item);
    writeAll(items.slice(0, 200)); // keep the store bounded
  },

  remove(id: string): void {
    const items = readAll().filter((i) => i.id !== id);
    writeAll(items);
  },

  search(query: string): TaskHistoryItem[] {
    const q = query.trim().toLowerCase();
    if (!q) return this.list();
    return this.list().filter((i) => i.prompt.toLowerCase().includes(q));
  },
};
