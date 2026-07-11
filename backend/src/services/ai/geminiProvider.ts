import { env } from "../../config/env";
import { AIProvider, PlanGenerationMeta, ProviderVerifyResult, TaskPlan } from "../../types";
import { buildPlannerSystemPrompt, buildSummarizerPrompt, parseJsonResponse } from "./prompts";
import { normalizeRawPlan, RawPlan } from "./planNormalizer";
import { AIProviderError, classifyHttpError, fetchWithTimeout } from "./errors";
import { createLogger } from "../../utils/logger";

const logger = createLogger("GeminiProvider");

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const PROVIDER = "gemini";

// The exact model used in the independently-verified standalone script.
// generatePlan/summarize use env.gemini.model (defaults to this same value),
// but the self-test pins it explicitly so the diagnostic never drifts if the
// configured model changes.
const STANDALONE_VERIFIED_MODEL = "gemini-2.5-flash";

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
}

/**
 * Set once per process by runSelfTest() after a bare-minimum request (byte-
 * for-byte the same shape as the proven-working standalone script) succeeds
 * with the configured key. Once true, a later "API_KEY_INVALID"-looking
 * response is known NOT to be a bad key — see classifyHttpError's
 * `keyProvenValid` option — and gets classified as `request_rejected`
 * instead, so the operator isn't sent chasing a credential that already
 * works.
 */
let keyProvenValidStandalone = false;

function authHeaders(): Record<string, string> {
  // Header-based auth (recommended by Google for server-side calls) — the
  // key is used exactly as loaded from env.ts, which now trims/unquotes it
  // at the source so this is guaranteed to match the standalone script's
  // literal string byte-for-byte (see config/env.ts: cleanEnvValue).
  return {
    "Content-Type": "application/json",
    "x-goog-api-key": env.gemini.apiKey,
  };
}

/** The exact body shape used by the independently-verified standalone script: no role, no systemInstruction, no generationConfig. */
function standaloneBody(text: string) {
  return { contents: [{ parts: [{ text }] }] };
}

/**
 * BrowserPilot's real request body. Two additions vs. the standalone script:
 *  - `systemInstruction` — a separate, officially-documented top-level field
 *    for the system prompt (NOT part of `contents`, so it can't collide with
 *    the "no role on contents" shape above). Needed so the planner's system
 *    prompt doesn't have to be concatenated into the user turn.
 *  - `generationConfig.responseMimeType: "application/json"` — documented
 *    JSON-mode flag so the planner gets back parseable JSON instead of
 *    prose. Both fields are part of the public v1beta generateContent
 *    schema, not a newer/unsupported payload shape.
 * `contents[0].role` was dropped (the standalone script omits it and Gemini
 * defaults an unset role to "user") purely to keep the two request shapes as
 * close as possible — one less variable when comparing them.
 */
function browserPilotBody(systemPrompt: string, userPrompt: string) {
  return {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
    },
  };
}

interface RawRequestResult {
  ok: boolean;
  status: number;
  bodyText: string;
  url: string;
  requestBody: unknown;
}

/** Performs one raw generateContent call and returns everything needed for diagnostics, without throwing. */
async function rawGeminiRequest(model: string, requestBody: unknown): Promise<RawRequestResult> {
  const url = `${BASE_URL}/${model}:generateContent`;
  const response = await fetchWithTimeout(
    url,
    { method: "POST", headers: authHeaders(), body: JSON.stringify(requestBody) },
    env.ai.timeoutMs,
    PROVIDER
  );
  const bodyText = await response.text();
  return { ok: response.ok, status: response.status, bodyText, url, requestBody };
}

function logHeadersExcludingKey() {
  const { "x-goog-api-key": _omit, ...safe } = authHeaders();
  return safe;
}

/**
 * Startup self-test, run once from verify():
 *  1. Sends the exact standalone-script-shaped request. If Google accepts
 *     it, the key is proven valid and `keyProvenValidStandalone` is set —
 *     this is the ground truth every later error is judged against.
 *  2. Immediately sends BrowserPilot's real request shape. If THIS fails
 *     while step 1 succeeded, it's conclusively a request-shape/model
 *     problem, not a credential problem — full diagnostics are logged and
 *     nothing is misreported as "invalid key".
 */
async function runSelfTest(): Promise<ProviderVerifyResult> {
  const standalone = await rawGeminiRequest(STANDALONE_VERIFIED_MODEL, standaloneBody("Reply only with OK"));

  if (!standalone.ok) {
    logger.error(
      `Standalone-shape request failed too (status ${standalone.status}) — the key itself is the problem, not BrowserPilot's request shape.`
    );
    logger.error(`Response: ${standalone.bodyText.slice(0, 500)}`);
    return {
      ok: false,
      message: `Gemini API key invalid or unreachable: HTTP ${standalone.status} — ${standalone.bodyText.slice(0, 200)}`,
    };
  }

  logger.info("Standalone request successful.");
  keyProvenValidStandalone = true;

  const real = await rawGeminiRequest(env.gemini.model, browserPilotBody("Reply with the single word: ok", "ping"));

  if (!real.ok) {
    logger.error("BrowserPilot request differs from standalone.");
    logger.error(`URL: ${real.url}`);
    logger.error("Headers (excluding API key):", logHeadersExcludingKey());
    logger.error("Body:", real.requestBody);
    logger.error(`HTTP status: ${real.status}`);
    logger.error(`Full response: ${real.bodyText}`);

    const standaloneKeys = Object.keys(standalone.requestBody as object);
    const realKeys = Object.keys(real.requestBody as object);
    const addedFields = realKeys.filter((k) => !standaloneKeys.includes(k));
    logger.error(
      `Diff vs. standalone body: added top-level field(s) [${addedFields.join(", ")}]; model "${env.gemini.model}" vs standalone-verified "${STANDALONE_VERIFIED_MODEL}".`
    );

    const kind = classifyHttpError(real.status, real.bodyText, { keyProvenValid: true });
    return {
      ok: false,
      message: `Key is valid (standalone request succeeded), but BrowserPilot's request shape was rejected (${kind}): HTTP ${real.status} — ${real.bodyText.slice(0, 200)}`,
    };
  }

  return { ok: true, message: "Gemini connected successfully (standalone and BrowserPilot request shapes both verified)" };
}

async function callGemini(
  systemPrompt: string,
  userPrompt: string
): Promise<{ text: string; usage?: PlanGenerationMeta["tokenUsage"] }> {
  if (!env.gemini.apiKey) {
    throw new AIProviderError("GEMINI_API_KEY is not set", "no_key", PROVIDER);
  }

  const url = `${BASE_URL}/${env.gemini.model}:generateContent`;

  const response = await fetchWithTimeout(
    url,
    { method: "POST", headers: authHeaders(), body: JSON.stringify(browserPilotBody(systemPrompt, userPrompt)) },
    env.ai.timeoutMs,
    PROVIDER
  );

  if (!response.ok) {
    const body = await response.text();
    const kind = classifyHttpError(response.status, body, { keyProvenValid: keyProvenValidStandalone });
    throw new AIProviderError(`Gemini API error ${response.status}: ${body.slice(0, 300)}`, kind, PROVIDER);
  }

  const data = (await response.json()) as GeminiResponse;
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) throw new AIProviderError("Gemini API returned an empty response", "empty_response", PROVIDER);

  const usage = data.usageMetadata
    ? {
        input: data.usageMetadata.promptTokenCount,
        output: data.usageMetadata.candidatesTokenCount,
        total: data.usageMetadata.totalTokenCount,
      }
    : undefined;

  return { text, usage };
}

export const geminiProvider: AIProvider = {
  name: PROVIDER,

  async verify(): Promise<ProviderVerifyResult> {
    if (!env.gemini.apiKey) {
      return { ok: false, message: "No GEMINI_API_KEY set" };
    }
    try {
      return await runSelfTest();
    } catch (err) {
      return { ok: false, message: `Gemini verification failed: ${String(err)}` };
    }
  },

  async generatePlan(prompt: string): Promise<{ plan: TaskPlan; meta: PlanGenerationMeta }> {
    const startedAt = Date.now();
    logger.info("Planning with Gemini...");
    try {
      const { text, usage } = await callGemini(buildPlannerSystemPrompt(), prompt);
      const planningMs = Date.now() - startedAt;
      logger.info(`Plan received from Gemini in ${planningMs}ms`, usage ? { tokens: usage } : undefined);

      let parsed: RawPlan;
      try {
        parsed = parseJsonResponse<RawPlan>(text);
      } catch (err) {
        throw new AIProviderError(`Failed to parse Gemini plan JSON: ${String(err)}`, "parse_error", PROVIDER);
      }

      const plan = normalizeRawPlan(parsed, true);
      return { plan, meta: { source: "ai", provider: PROVIDER, planningMs, tokenUsage: usage } };
    } catch (err) {
      const aiErr = err instanceof AIProviderError ? err : new AIProviderError(String(err), "unknown", PROVIDER);
      logger.error(`Gemini planning failed (${aiErr.kind}): ${aiErr.message}`);
      throw aiErr;
    }
  },

  async summarize(input): Promise<{ text: string; meta: PlanGenerationMeta }> {
    const startedAt = Date.now();
    try {
      const { text, usage } = await callGemini(
        "You are a precise, factual summarization assistant.",
        buildSummarizerPrompt(input)
      );
      const planningMs = Date.now() - startedAt;
      return { text: text.trim(), meta: { source: "ai", provider: PROVIDER, planningMs, tokenUsage: usage } };
    } catch (err) {
      const aiErr = err instanceof AIProviderError ? err : new AIProviderError(String(err), "unknown", PROVIDER);
      logger.error(`Gemini summarize failed (${aiErr.kind}): ${aiErr.message}`);
      throw aiErr;
    }
  },
};
