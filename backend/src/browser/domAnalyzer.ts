import { Page, Locator } from "playwright";
import { SiteSelectorMap } from "./selectors";
import { parsePriceToNumber } from "../utils/price";
import { createLogger } from "../utils/logger";

const logger = createLogger("DomAnalyzer");

async function pageContext(page: Page): Promise<string> {
  const title = await page.title().catch(() => "(unknown title)");
  return `url=${page.url()} title="${title}"`;
}

/**
 * Returns the first selector candidate that resolves to a visible element,
 * or null. Logs every attempt at debug level (selector tried, found/not
 * found) and the winning selector at info level, so a failure is
 * diagnosable from logs alone instead of a bare "not found".
 */
export async function findFirstVisible(
  page: Page,
  candidates: string[],
  timeoutMs = 4000
): Promise<Locator | null> {
  for (const selector of candidates) {
    try {
      const locator = page.locator(selector).first();
      await locator.waitFor({ state: "visible", timeout: timeoutMs });
      const count = await page.locator(selector).count().catch(() => 1);
      logger.debug(`Selector matched: "${selector}" (${count} element(s)) — ${await pageContext(page)}`);
      return locator;
    } catch {
      logger.debug(`Selector attempt failed: "${selector}"`);
    }
  }
  logger.warn(`All ${candidates.length} selector candidate(s) failed — ${await pageContext(page)}. Tried: [${candidates.join(", ")}]`);
  return null;
}

/**
 * Waits for a search-results container to actually appear (not just
 * "domcontentloaded", which can fire before results render), then returns
 * the first result link that is NOT one of the site's known sponsored/ad
 * selectors. This is the "submit → networkidle → wait for container →
 * ensure results exist → skip ads → click first organic result" flow.
 */
export async function findFirstOrganicResult(
  page: Page,
  siteMap: SiteSelectorMap,
  timeoutMs = 8000
): Promise<Locator | null> {
  if (siteMap.resultsContainer?.length) {
    const container = await findFirstVisible(page, siteMap.resultsContainer, timeoutMs);
    if (!container) {
      logger.warn(`Results container never appeared — ${await pageContext(page)}`);
      return null;
    }
  }

  const sponsoredHrefsOrText = new Set<string>();
  if (siteMap.sponsoredSelectors?.length) {
    for (const sponsoredSelector of siteMap.sponsoredSelectors) {
      try {
        const count = await page.locator(sponsoredSelector).count();
        for (let i = 0; i < count; i++) {
          const text = await page.locator(sponsoredSelector).nth(i).innerText().catch(() => "");
          if (text) sponsoredHrefsOrText.add(text.trim());
        }
      } catch {
        // ignore — sponsored-detection is best-effort
      }
    }
    if (sponsoredHrefsOrText.size) {
      logger.debug(`Flagged ${sponsoredHrefsOrText.size} sponsored/ad result(s) to skip`);
    }
  }

  for (const selector of siteMap.firstResult) {
    try {
      const candidates = page.locator(selector);
      const count = await candidates.count();
      for (let i = 0; i < Math.min(count, 5); i++) {
        const candidate = candidates.nth(i);
        const visible = await candidate.isVisible().catch(() => false);
        if (!visible) continue;
        const text = (await candidate.innerText().catch(() => "")).trim();
        if (text && sponsoredHrefsOrText.has(text)) {
          logger.debug(`Skipping sponsored/ad result: "${text.slice(0, 60)}"`);
          continue;
        }
        logger.info(`Organic result chosen via "${selector}" (index ${i}): "${text.slice(0, 80)}"`);
        return candidate;
      }
    } catch {
      // try next selector strategy
    }
  }

  logger.warn(`No organic result found across ${siteMap.firstResult.length} selector(s) — ${await pageContext(page)}`);
  return null;
}

/**
 * Planner-optimization helper (Priority 2): if a site has a known
 * search-results URL shape and the current URL no longer matches it, the
 * site already redirected straight to a destination page (e.g. Wikipedia's
 * exact-match redirect, or a site that auto-opens a single result). In that
 * case a "click first result" step is not just unnecessary, it would fail —
 * so the caller can skip it instead of burning a retry budget on it.
 */
export function looksLikeSearchResultsPage(page: Page, siteMap: SiteSelectorMap): boolean {
  if (!siteMap.searchUrlPattern) return true; // unknown shape — assume still on results, don't guess
  return siteMap.searchUrlPattern.test(page.url());
}

/** Snapshot used by verifyNavigationOccurred to confirm a click actually changed the page. */
export interface PageSnapshot {
  url: string;
  title: string;
}

export async function snapshotPage(page: Page): Promise<PageSnapshot> {
  return { url: page.url(), title: await page.title().catch(() => "") };
}

/** Confirms a click genuinely navigated somewhere new (catches stale/no-op clicks). */
export async function verifyNavigationOccurred(page: Page, before: PageSnapshot): Promise<boolean> {
  await page.waitForLoadState("domcontentloaded", { timeout: 3000 }).catch(() => undefined);
  const after = await snapshotPage(page);
  const changed = after.url !== before.url || after.title !== before.title;
  if (!changed) {
    logger.warn(`Click did not appear to navigate anywhere — still at ${before.url}`);
  }
  return changed;
}

/** Pulls a short, readable summary of the current page (heading + lead paragraphs). Generic fallback used when no site-specific pipeline applies. */
export async function extractPageSummary(page: Page, maxChars = 1200): Promise<string> {
  try {
    const heading = await page.locator("h1").first().innerText({ timeout: 2000 }).catch(() => "");
    const metaDescription = await page
      .locator("meta[name='description']")
      .first()
      .getAttribute("content")
      .catch(() => null);

    const paragraphs = await page
      .locator("p")
      .allInnerTexts()
      .catch(() => [] as string[]);

    const bodyText = paragraphs.filter((p) => p.trim().length > 40).slice(0, 6).join(" ");

    const combined = [heading, metaDescription, bodyText].filter(Boolean).join(" — ");
    return combined.slice(0, maxChars) || "(no readable text content found on this page)";
  } catch (err) {
    logger.warn("extractPageSummary failed", err);
    return "(failed to read page content)";
  }
}

/**
 * Wikipedia extraction pipeline (Priority 3): first paragraph → summary
 * section → whole article content, in that preference order.
 */
export async function extractWikipediaContent(page: Page, siteMap: SiteSelectorMap, maxChars = 1200): Promise<string> {
  const candidates = siteMap.contentCandidates || [];
  for (const selector of candidates) {
    try {
      const text = await page.locator(selector).first().innerText({ timeout: 2000 });
      const trimmed = text.trim();
      if (trimmed.length > 40) {
        logger.info(`Wikipedia content extracted via "${selector}" (${trimmed.length} chars)`);
        return trimmed.slice(0, maxChars);
      }
    } catch {
      logger.debug(`Wikipedia content selector failed: "${selector}"`);
    }
  }
  return extractPageSummary(page, maxChars);
}

/**
 * GitHub extraction pipeline (Priority 3): README → About panel → repo
 * description, in that preference order.
 */
export async function extractGithubContent(page: Page, siteMap: SiteSelectorMap, maxChars = 1200): Promise<string> {
  const candidates = siteMap.contentCandidates || [];
  for (const selector of candidates) {
    try {
      const text = await page.locator(selector).first().innerText({ timeout: 2000 });
      const trimmed = text.trim();
      if (trimmed.length > 15) {
        logger.info(`GitHub content extracted via "${selector}" (${trimmed.length} chars)`);
        return trimmed.slice(0, maxChars);
      }
    } catch {
      logger.debug(`GitHub content selector failed: "${selector}"`);
    }
  }
  return extractPageSummary(page, maxChars);
}

const PRICE_TEXT_PATTERN = /(?:₹|Rs\.?|INR|\$|USD)\s?[\d,]+(?:\.\d+)?/gi;
const PRICE_LABEL_HINTS = ["deal price", "current price", "offer price", "sale price", "price", "mrp", "discounted price"];

/**
 * Text-scan fallback used only when every dedicated price selector on the
 * page has failed. Scans visible body text for currency-shaped substrings
 * near price-labeling words and returns the most plausible candidate,
 * instead of giving up with "price not found" when a price is clearly
 * visible on screen just under markup we don't have a selector for yet.
 */
async function extractPriceFromVisibleText(page: Page): Promise<string | null> {
  try {
    const bodyText = await page.locator("body").innerText({ timeout: 2500 });
    const lower = bodyText.toLowerCase();

    // Prefer a currency match that appears near one of the price-label hints.
    for (const hint of PRICE_LABEL_HINTS) {
      const hintIndex = lower.indexOf(hint);
      if (hintIndex === -1) continue;
      const windowText = bodyText.slice(hintIndex, hintIndex + 120);
      const match = windowText.match(PRICE_TEXT_PATTERN);
      if (match?.[0]) return match[0].trim();
    }

    // Otherwise just take the first currency-shaped substring on the page.
    const anyMatch = bodyText.match(PRICE_TEXT_PATTERN);
    return anyMatch?.[0]?.trim() ?? null;
  } catch {
    return null;
  }
}

/**
 * Price extraction pipeline (Priority 3): tries every dedicated selector in
 * the site's fallback chain first (deal price → current price → MRP, in
 * that order), and only falls back to a currency-pattern text scan of the
 * visible page if every selector misses — so a real, on-screen price is
 * never reported as "not found".
 */
export async function extractPriceRobust(page: Page, siteMap: SiteSelectorMap): Promise<string> {
  const candidates = siteMap.priceCandidates || [];
  for (const selector of candidates) {
    try {
      const locator = page.locator(selector).first();
      await locator.waitFor({ state: "visible", timeout: 2000 });
      let text = "";

try {
  text = await locator.innerText();
} catch {
  text = (await locator.textContent()) || "";
}
      if (text.trim()) {
        logger.info(`Price extracted via selector "${selector}": ${text.trim()}`);
        return text.trim();
      }
    } catch {
      logger.debug(`Price selector failed: "${selector}"`);
    }
  }

  logger.warn(`All ${candidates.length} price selector(s) missed — falling back to visible-text scan`);
  const fromText = await extractPriceFromVisibleText(page);
  if (fromText) {
    logger.info(`Price recovered from visible text scan: ${fromText}`);
    return fromText;
  }

  logger.warn(`No price found via selectors or text scan — ${await pageContext(page)}`);
  return "(price not found)";
}

export { parsePriceToNumber };

export async function extractText(
  page: Page,
  candidates: string[],
  fallback = "(not found)"
): Promise<string> {
  const locator = await findFirstVisible(page, candidates, 3000);
  if (!locator) return fallback;
  try {
    return (await locator.innerText()).trim();
  } catch {
    return fallback;
  }
}

/** Extracts a simple table (headers + rows) from the first <table> on the page, if any. */
export async function extractFirstTable(
  page: Page
): Promise<{ headers: string[]; rows: string[][] } | null> {
  const table = page.locator("table").first();
  const count = await page.locator("table").count();
  if (count === 0) return null;

  try {
    const headers = await table.locator("th").allInnerTexts();
    const rowLocators = await table.locator("tbody tr").all();
    const rows: string[][] = [];
    for (const row of rowLocators.slice(0, 10)) {
      const cells = await row.locator("td").allInnerTexts();
      if (cells.length) rows.push(cells.map((c) => c.trim()));
    }
    return { headers: headers.map((h) => h.trim()), rows };
  } catch (err) {
    logger.warn("extractFirstTable failed", err);
    return null;
  }
}

/** Detects common success/confirmation indicators after a form submission. */
export async function detectConfirmation(page: Page): Promise<string> {
  const candidates = [
    "text=/thank you/i",
    "text=/success/i",
    "text=/submitted/i",
    "#submit ~ .modal-content",
    ".modal-content",
  ];
  for (const selector of candidates) {
    try {
      const locator = page.locator(selector).first();
      if (await locator.isVisible({ timeout: 1500 })) {
        return (await locator.innerText()).trim().slice(0, 300);
      }
    } catch {
      // keep trying
    }
  }
  return "No explicit confirmation message detected; submission action completed without errors.";
}
