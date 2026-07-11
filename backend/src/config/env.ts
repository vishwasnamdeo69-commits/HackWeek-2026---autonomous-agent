import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function toBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.trim().toLowerCase() === "true";
}

function toInt(value: string | undefined, fallback: number): number {
  const parsed = value !== undefined ? parseInt(value, 10) : NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Sanitizes a raw env value before it's used anywhere sensitive (API keys,
 * headers). `.env` files edited/saved on Windows, or keys copy-pasted with
 * surrounding quotes, can leave a trailing \r, trailing space, or wrapping
 * quote characters in `process.env.X` that are invisible in a text editor
 * but make the string byte-different from a clean literal — which is
 * exactly the kind of difference that makes an otherwise-valid API key get
 * rejected by a strict exact-match auth check. A hardcoded `const KEY = "…"`
 * in a standalone script never goes through this path, which is why it can
 * work while the same-looking key loaded from `.env` fails.
 */
function cleanEnvValue(value: string | undefined): string {
  if (!value) return "";
  let out = value.trim();
  if (out.length >= 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      out = out.slice(1, -1).trim();
    }
  }
  return out;
}

export type AIProviderName = "gemini" | "openai" | "claude";

function resolveProvider(): AIProviderName {
  const raw = (process.env.AI_PROVIDER || "gemini").trim().toLowerCase();
  if (raw === "gemini" || raw === "openai" || raw === "claude") return raw;
  console.warn(
    `[env] Unrecognized AI_PROVIDER "${raw}", falling back to "gemini".`
  );
  return "gemini";
}

export const env = {
  port: toInt(process.env.PORT, 4000),
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",

  aiProvider: resolveProvider(),

  gemini: {
    apiKey: cleanEnvValue(process.env.GEMINI_API_KEY),
    model: cleanEnvValue(process.env.GEMINI_MODEL) || "gemini-2.5-flash",
  },
  openai: {
    apiKey: cleanEnvValue(process.env.OPENAI_API_KEY),
    model: cleanEnvValue(process.env.OPENAI_MODEL) || "gpt-4o-mini",
  },
  claude: {
    apiKey: cleanEnvValue(process.env.ANTHROPIC_API_KEY),
    model: cleanEnvValue(process.env.ANTHROPIC_MODEL) || "claude-sonnet-4-6",
  },

  browser: {
    headless: toBool(process.env.BROWSER_HEADLESS, true),
    navTimeoutMs: toInt(process.env.BROWSER_NAV_TIMEOUT_MS, 30000),
    actionTimeoutMs: toInt(process.env.BROWSER_ACTION_TIMEOUT_MS, 10000),
  },

  execution: {
    maxStepRetries: toInt(process.env.MAX_STEP_RETRIES, 2),
    maxPlanSteps: toInt(process.env.MAX_PLAN_STEPS, 14),
  },

  ai: {
    timeoutMs: toInt(process.env.AI_TIMEOUT_MS, 20000),
  },
};

/** Returns true if the configured AI provider actually has an API key set. */
export function hasActiveProviderKey(): boolean {
  switch (env.aiProvider) {
    case "gemini":
      return env.gemini.apiKey.length > 0;
    case "openai":
      return env.openai.apiKey.length > 0;
    case "claude":
      return env.claude.apiKey.length > 0;
    default:
      return false;
  }
}
