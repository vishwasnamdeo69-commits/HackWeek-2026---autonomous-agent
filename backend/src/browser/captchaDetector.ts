import { Page } from "playwright";
import { createLogger } from "../utils/logger";

const logger = createLogger("CaptchaDetector");

const URL_PATTERNS = [/google\.[^/]+\/sorry/i, /recaptcha/i, /hcaptcha/i, /cf-challenge/i, /captcha/i];

const TEXT_PATTERNS = [
  /unusual traffic/i,
  /i'?m not a robot/i,
  /verify you are human/i,
  /confirm you are human/i,
  /checking your browser/i,
  /human verification/i,
  /security check/i,
];

export interface CaptchaCheckResult {
  detected: boolean;
  reason?: string;
}

/**
 * Cheap, fast check: looks at the URL first (no DOM read needed), then falls
 * back to a short text scan of the page body. Designed to be called after
 * every navigation/search without materially slowing down normal execution.
 */
export async function detectCaptcha(page: Page): Promise<CaptchaCheckResult> {
  const url = page.url();
  for (const pattern of URL_PATTERNS) {
    if (pattern.test(url)) {
      logger.warn(`CAPTCHA suspected from URL pattern: ${pattern} on ${url}`);
      return { detected: true, reason: `URL matched ${pattern.source}` };
    }
  }

  try {
    const bodyText = await page.locator("body").innerText({ timeout: 1500 });
    const sample = bodyText.slice(0, 2000);
    for (const pattern of TEXT_PATTERNS) {
      if (pattern.test(sample)) {
        logger.warn(`CAPTCHA suspected from page text pattern: ${pattern}`);
        return { detected: true, reason: `Page text matched "${pattern.source}"` };
      }
    }
  } catch {
    // If we can't read the body, don't block execution on that alone.
  }

  return { detected: false };
}

/**
 * Polls the page waiting for the CAPTCHA to clear — either the URL moves on,
 * the page reloads to different content, or the flagged text disappears.
 * Returns when resolved, or after maxWaitMs elapses (caller decides what to
 * do if it times out — typically fail the step gracefully rather than hang
 * forever).
 */
export async function waitForCaptchaResolution(
  page: Page,
  options: { pollIntervalMs?: number; maxWaitMs?: number; shouldAbort?: () => boolean } = {}
): Promise<boolean> {
  const pollIntervalMs = options.pollIntervalMs ?? 3000;
  const maxWaitMs = options.maxWaitMs ?? 10 * 60 * 1000; // 10 minutes — human solves it
  const startedAt = Date.now();

  while (Date.now() - startedAt < maxWaitMs) {
    if (options.shouldAbort?.()) {
      logger.info("CAPTCHA wait aborted (task stopped by user)");
      return false;
    }
    await page.waitForTimeout(pollIntervalMs);
    try {
      const stillBlocked = await detectCaptcha(page);
      if (!stillBlocked.detected) {
        logger.info("CAPTCHA no longer detected — resuming execution");
        return true;
      }
    } catch (err) {
      logger.warn("Error while polling for CAPTCHA resolution", err);
    }
  }

  logger.warn("Timed out waiting for CAPTCHA resolution");
  return false;
}
