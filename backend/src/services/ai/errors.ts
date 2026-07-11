export type AIErrorKind =
  | "no_key"
  | "invalid_key"
  | "request_rejected"
  | "rate_limit"
  | "timeout"
  | "network"
  | "empty_response"
  | "parse_error"
  | "unknown";

export class AIProviderError extends Error {
  kind: AIErrorKind;
  provider: string;

  constructor(message: string, kind: AIErrorKind, provider: string) {
    super(message);
    this.name = "AIProviderError";
    this.kind = kind;
    this.provider = provider;
  }
}

/** Classifies an HTTP error response into a stable reason code used for logging/fallback decisions. */
export function classifyHttpError(
  status: number,
  bodyText: string,
  options: { keyProvenValid?: boolean } = {}
): AIErrorKind {
  const body = bodyText.toLowerCase();
  const looksLikeKeyError =
    status === 401 ||
    status === 403 ||
    (status === 400 &&
      (body.includes("api_key_invalid") || body.includes("invalid api key") || body.includes("api key not valid")));

  if (looksLikeKeyError) {
    // We've already proven this exact key authenticates successfully (via a
    // standalone-shaped request during verify()) — so a same-session
    // "invalid key" response is misleading. Something about THIS request
    // (not the credential) is being rejected; classify it as such instead
    // of telling the operator to go rotate a key that already works.
    return options.keyProvenValid ? "request_rejected" : "invalid_key";
  }
  if (status === 429) return "rate_limit";
  if (status >= 500) return "network";
  return "unknown";
}

export function describeFallbackReason(kind: AIErrorKind): string {
  switch (kind) {
    case "no_key":
      return "no API key configured";
    case "invalid_key":
      return "API key is invalid or unauthorized";
    case "request_rejected":
      return "request rejected despite a verified-valid key (see startup self-test log)";
    case "rate_limit":
      return "rate limit exceeded";
    case "timeout":
      return "request timed out";
    case "network":
      return "provider unavailable / network error";
    case "empty_response":
      return "provider returned an empty response";
    case "parse_error":
      return "provider response was not valid JSON";
    default:
      return "unknown provider error";
  }
}

/** Runs a fetch with a hard timeout, throwing an AIProviderError("timeout") if it's exceeded. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  provider: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new AIProviderError(`${provider} request timed out after ${timeoutMs}ms`, "timeout", provider);
    }
    throw new AIProviderError(
      `${provider} network error: ${err instanceof Error ? err.message : String(err)}`,
      "network",
      provider
    );
  } finally {
    clearTimeout(timer);
  }
}
