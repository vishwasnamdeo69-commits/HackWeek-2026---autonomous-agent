import { Page } from "playwright";
import { BrowserController } from "./browserController";
import { getSiteSelectors } from "./selectors";
import { findFirstVisible } from "./domAnalyzer";
import { detectCaptcha } from "./captchaDetector";
import { createLogger } from "../utils/logger";

const logger = createLogger("SearchEngines");

export const SEARCH_ENGINE_CHAIN = ["google", "duckduckgo", "bing"] as const;
export type SearchEngineKey = (typeof SEARCH_ENGINE_CHAIN)[number];

const ENGINE_URLS: Record<SearchEngineKey, string> = {
  google: "https://www.google.com",
  duckduckgo: "https://duckduckgo.com",
  bing: "https://www.bing.com",
};

export interface SearchAttemptResult {
  success: boolean;
  engineUsed?: SearchEngineKey;
  captcha?: { detected: true; reason: string };
  error?: string;
}

/**
 * Runs a general-purpose web search, trying engines in order
 * (Google → DuckDuckGo → Bing) and falling through automatically on
 * selector failure — but surfacing a CAPTCHA immediately to the caller
 * rather than silently burning through the whole chain, since a CAPTCHA
 * needs a human, not a different engine.
 */
export async function performResilientSearch(
  controller: BrowserController,
  query: string,
  startFrom: SearchEngineKey = "google"
): Promise<SearchAttemptResult> {
  const startIndex = SEARCH_ENGINE_CHAIN.indexOf(startFrom);
  const chain = SEARCH_ENGINE_CHAIN.slice(startIndex < 0 ? 0 : startIndex);

  for (const engine of chain) {
    const page = controller.getPage();
    try {
      logger.info(`Trying search engine: ${engine}`);
      await controller.goto(ENGINE_URLS[engine]);

      const captchaCheck = await detectCaptcha(page);
      if (captchaCheck.detected) {
        logger.warn(`CAPTCHA hit on ${engine} — surfacing to caller instead of hopping engines`);
        return { success: false, captcha: { detected: true, reason: captchaCheck.reason || "CAPTCHA detected" } };
      }

      const siteMap = getSiteSelectors(engine);
      const input = await findFirstVisible(page, siteMap.searchInput, 5000);
      if (!input) {
        logger.warn(`${engine}: search box not found, falling through to next engine`);
        continue;
      }

      await input.click();
      await input.fill(query);
      await Promise.all([
        page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined),
        input.press("Enter"),
      ]);

      const postSearchCaptcha = await detectCaptcha(page);
      if (postSearchCaptcha.detected) {
        return {
          success: false,
          captcha: { detected: true, reason: postSearchCaptcha.reason || "CAPTCHA detected" },
        };
      }

      const resultsFound = await waitForOrganicResults(page, engine);
      if (!resultsFound) {
        logger.warn(`${engine}: no results detected, falling through to next engine`);
        continue;
      }

      logger.info(`Search succeeded on ${engine}`);
      return { success: true, engineUsed: engine };
    } catch (err) {
      logger.warn(`${engine} search attempt failed: ${err instanceof Error ? err.message : err}`);
      continue;
    }
  }

  return { success: false, error: "All search engines (Google, DuckDuckGo, Bing) failed" };
}

async function waitForOrganicResults(page: Page, engine: SearchEngineKey): Promise<boolean> {
  const siteMap = getSiteSelectors(engine);
  try {
    await page.waitForLoadState("domcontentloaded", { timeout: 5000 }).catch(() => undefined);
    const locator = await findFirstVisible(page, siteMap.firstResult, 6000);
    return locator !== null;
  } catch {
    return false;
  }
}
