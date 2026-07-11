type Level = "info" | "warn" | "error" | "debug";

const COLORS: Record<Level, string> = {
  info: "\x1b[36m", // cyan
  warn: "\x1b[33m", // yellow
  error: "\x1b[31m", // red
  debug: "\x1b[90m", // gray
};
const RESET = "\x1b[0m";

function ts(): string {
  return new Date().toISOString().split("T")[1].replace("Z", "");
}

function write(level: Level, scope: string, message: string, meta?: unknown) {
  const color = COLORS[level];
  const prefix = `${color}[${ts()}] [${level.toUpperCase()}] [${scope}]${RESET}`;
  if (meta !== undefined) {
    // eslint-disable-next-line no-console
    console.log(`${prefix} ${message}`, meta);
  } else {
    // eslint-disable-next-line no-console
    console.log(`${prefix} ${message}`);
  }
}

export function createLogger(scope: string) {
  return {
    info: (message: string, meta?: unknown) => write("info", scope, message, meta),
    warn: (message: string, meta?: unknown) => write("warn", scope, message, meta),
    error: (message: string, meta?: unknown) => write("error", scope, message, meta),
    debug: (message: string, meta?: unknown) => write("debug", scope, message, meta),
  };
}

export type Logger = ReturnType<typeof createLogger>;
