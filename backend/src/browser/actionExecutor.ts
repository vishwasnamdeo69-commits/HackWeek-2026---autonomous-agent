import { Page } from "playwright";
import { BrowserController } from "./browserController";
import { getSiteSelectors, GENERIC_FIELD_SELECTORS, SiteSelectorMap } from "./selectors";
import { getSiteByKey } from "./siteRegistry";
import { performResilientSearch, SEARCH_ENGINE_CHAIN, SearchEngineKey } from "./searchEngines";
import { detectCaptcha } from "./captchaDetector";
import {
  findFirstVisible,
  findFirstOrganicResult,
  extractPageSummary,
  extractWikipediaContent,
  extractGithubContent,
  extractPriceRobust,
  extractText,
  extractFirstTable,
  detectConfirmation,
  looksLikeSearchResultsPage,
  snapshotPage,
  verifyNavigationOccurred,
} from "./domAnalyzer";
import { ActionResult, ExecutionContext, ExtractedItem, TaskStep } from "../types";
import { createLogger } from "../utils/logger";

const logger = createLogger("ActionExecutor");

function fail(error: string): ActionResult {
  return { success: false, error };
}

function ok(extra: Partial<ActionResult> = {}): ActionResult {
  return { success: true, ...extra };
}

function isSearchEngineKey(site?: string): site is SearchEngineKey {
  return !!site && (SEARCH_ENGINE_CHAIN as readonly string[]).includes(site);
}

function isResultTarget(target?: string): boolean {
  const t = (target || "").toLowerCase();
  return t.includes("result") || t.includes("link");
}

function effectiveSiteOf(step: TaskStep, context: ExecutionContext): string | undefined {
  return step.site || context.activeSite;
}

/** Resolves a step's `target` into a real, absolute URL, understanding bare site names too. */
function resolveNavigateUrl(target: string): string {
  const trimmed = target.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const bySite = getSiteByKey(trimmed.toLowerCase());
  if (bySite) return bySite.homeUrl;

  // Looks like a bare domain (e.g. "github.com") — just needs a scheme.
  if (/^[a-z0-9-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) return `https://${trimmed}`;

  // Last resort: treat it as a site key lookup failure and assume it's a domain fragment.
  return `https://${trimmed.replace(/\s+/g, "")}`;
}

async function checkCaptcha(page: Page): Promise<ActionResult | null> {
  const result = await detectCaptcha(page);
  if (result.detected) {
    return { success: false, captcha: { reason: result.reason || "CAPTCHA / verification page detected" } };
  }
  return null;
}

/** Resolves a locator for a free-text element description, trying several strategies. */
async function resolveTargetLocator(page: Page, step: TaskStep, context: ExecutionContext) {
  const target = (step.target || "").trim().toLowerCase();
  const effectiveSite = effectiveSiteOf(step, context);

  // 1. Known generic field label (e.g. "submit button", "email field")
  if (GENERIC_FIELD_SELECTORS[target]) {
    const locator = await findFirstVisible(page, GENERIC_FIELD_SELECTORS[target]);
    if (locator) return locator;
  }

  // 2. Site-specific "first result" link — organic only, ads/sponsored skipped.
  if (isResultTarget(target)) {
    const siteMap = getSiteSelectors(effectiveSite);
    const locator = await findFirstOrganicResult(page, siteMap);
    if (locator) return locator;
  }

  // 3. Try matching visible text on the page (buttons, links, labels)
  if (step.target) {
    try {
      const byText = page.getByText(step.target, { exact: false }).first();
      if (await byText.isVisible({ timeout: 1500 })) return byText;
    } catch {
      // fall through
    }
    try {
      const byRole = page.getByRole("button", { name: step.target }).first();
      if (await byRole.isVisible({ timeout: 1500 })) return byRole;
    } catch {
      // fall through
    }
  }

  return null;
}

async function performSearch(
  page: Page,
  controller: BrowserController,
  step: TaskStep,
  context: ExecutionContext
): Promise<ActionResult> {
  const query = step.value;
  if (!query) return fail("Search step is missing a query value");

  // General web search (no specific non-engine site named) → resilient
  // Google → DuckDuckGo → Bing chain with built-in CAPTCHA short-circuiting.
  // Explicit "google"/"duckduckgo"/"bing" site tags are honored as the
  // starting engine (Priority 6 — "if user explicitly requests Google, use
  // Google"), everything else in the chain is only a fallback.
  if (!step.site || isSearchEngineKey(step.site)) {
    const startFrom: SearchEngineKey = isSearchEngineKey(step.site) ? step.site : "google";
    logger.info(`Resilient web search starting from ${startFrom}: "${query}"`);
    const result = await performResilientSearch(controller, query, startFrom);

    if (result.captcha) {
      return { success: false, captcha: result.captcha };
    }
    if (!result.success) {
      return fail(result.error || "All search engines failed");
    }

    context.activeSite = result.engineUsed;
    logger.info(`Search resolved via engine: ${result.engineUsed}`);
    return ok({ engineUsed: result.engineUsed });
  }

  // Site-specific search (Amazon, GitHub, Wikipedia, ...).
  const siteMap = getSiteSelectors(step.site);
  const input = await findFirstVisible(page, siteMap.searchInput);
  if (!input) return fail(`Could not locate a search box for site "${step.site}"`);

  await input.click();
  await input.fill(query);
  logger.info(`Submitting search on ${step.site}: "${query}"`);

  if (siteMap.searchSubmit?.length) {
    const submit = await findFirstVisible(page, siteMap.searchSubmit, 2000);
    if (submit) {
      await Promise.all([
        page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined),
        submit.click(),
      ]);
    } else {
      await Promise.all([
        page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined),
        input.press("Enter"),
      ]);
    }
  } else {
    await Promise.all([
      page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined),
      input.press("Enter"),
    ]);
  }

  const captchaResult = await checkCaptcha(page);
  if (captchaResult) return captchaResult;

  // Planner-optimization signal (Priority 2): if the site already redirected
  // past the results page (e.g. Wikipedia's exact-match auto-redirect), log
  // it now so a subsequent "click first result" step can be skipped cleanly
  // instead of hunting for a results list that no longer exists.
  if (!looksLikeSearchResultsPage(page, siteMap)) {
    logger.info(`${step.site} redirected straight to a destination page — a click-through step is unnecessary`);
  }

  context.activeSite = step.site;
  return ok();
}

async function performExtract(page: Page, step: TaskStep, context: ExecutionContext): Promise<ActionResult> {
  const goal = (step.extractionGoal || "summary").toLowerCase();
  const effectiveSite = effectiveSiteOf(step, context);
  const siteMap = getSiteSelectors(effectiveSite);
  const sourceUrl = page.url();
  const items: ExtractedItem[] = [];

  switch (goal) {
    case "price": {
      // Fallback-chain price pipeline (Priority 3): dedicated selectors
      // first, then a visible-text currency scan — never reports "not
      // found" if a price is actually on screen.
      const price = await extractPriceRobust(page, siteMap);
      const title = siteMap.titleCandidates
        ? await extractText(page, siteMap.titleCandidates, step.value || "Result")
        : step.value || "Result";
      items.push({ label: title || effectiveSite || "Item", value: price, sourceUrl });
      return ok({ extracted: items, comparisonRow: [effectiveSite || "site", title, price] });
    }
    case "table": {
      const table = await extractFirstTable(page);
      if (table) {
        table.rows.slice(0, 5).forEach((row, i) => {
          items.push({
            label: table.headers[0] ? `${table.headers[0]} ${i + 1}` : `Row ${i + 1}`,
            value: row.join(" | "),
            sourceUrl,
          });
        });
      } else if (effectiveSite === "github") {
        const content = await extractGithubContent(page, siteMap);
        items.push({ label: "Repository content", value: content, sourceUrl });
      } else {
        const summary = await extractPageSummary(page);
        items.push({ label: "Page summary", value: summary, sourceUrl });
      }
      return ok({ extracted: items });
    }
    case "confirmation": {
      const confirmation = await detectConfirmation(page);
      items.push({ label: "Form submission", value: confirmation, sourceUrl });
      return ok({ extracted: items });
    }
    case "weather": {
      const summary = await extractPageSummary(page, 400);
      items.push({ label: "Weather", value: summary, sourceUrl });
      return ok({ extracted: items });
    }
    case "search_results":
    case "summary":
    default: {
      // Site-aware content pipelines (Priority 3): Wikipedia prefers the
      // lede paragraph, GitHub prefers README/About, everything else falls
      // back to the generic heading+paragraphs summary.
      let value: string;
      let label = "Page summary";
      if (effectiveSite === "wikipedia") {
        value = await extractWikipediaContent(page, siteMap);
        label = "Article summary";
      } else if (effectiveSite === "github") {
        value = await extractGithubContent(page, siteMap);
        label = "Repository content";
      } else {
        value = await extractPageSummary(page);
      }
      items.push({ label, value, sourceUrl });
      return ok({ extracted: items });
    }
  }
}

export const actionExecutor = {
  /** Executes one attempt of the given step. Retries are handled by the execution engine. */
  async execute(controller: BrowserController, step: TaskStep, context: ExecutionContext): Promise<ActionResult> {
    const page = controller.getPage();

    try {
      switch (step.action) {
        case "navigate": {
          if (!step.target) return fail("Navigate step is missing a target URL");
          const url = resolveNavigateUrl(step.target);
          logger.info(`Navigating directly to ${url}`);
          await controller.goto(url);
          const captchaResult = await checkCaptcha(page);
          if (captchaResult) return captchaResult;
          context.activeSite = step.site;
          return ok();
        }

        case "search":
          return await performSearch(page, controller, step, context);

        case "click": {
          // Planner optimization (Priority 2): if this click targets "the
          // first search result" but the site already redirected straight
          // to a destination page (Wikipedia exact-match, single-result
          // auto-open, etc.), there is no results list left to click —
          // skip cleanly instead of failing to find one.
          if (isResultTarget(step.target)) {
            const effectiveSite = effectiveSiteOf(step, context);
            const siteMap: SiteSelectorMap = getSiteSelectors(effectiveSite);
            if (!looksLikeSearchResultsPage(page, siteMap)) {
              logger.info(`Already on destination page (${page.url()}) — skipping click step "${step.label}"`);
              return ok({ skipped: true });
            }
          }

          const before = await snapshotPage(page);
          const locator = await resolveTargetLocator(page, step, context);
          if (!locator) return fail(`Could not find an element matching "${step.target}"`);
          await locator.click();
          await page.waitForLoadState("domcontentloaded").catch(() => undefined);

          // Verify the click actually did something (Priority 10 — catches
          // stale-element/no-op clicks). Only enforced as a diagnostic log
          // for result-link clicks, where navigation is expected; other
          // clicks (e.g. a form submit that opens an in-page modal) are
          // legitimately allowed to not change the URL/title.
          if (isResultTarget(step.target)) {
            await verifyNavigationOccurred(page, before);
          }

          const captchaResult = await checkCaptcha(page);
          if (captchaResult) return captchaResult;
          return ok();
        }

        case "type": {
          const locator = await resolveTargetLocator(page, step, context);
          if (!locator) return fail(`Could not find a field matching "${step.target}"`);
          const value = step.value;
          if (!value) return fail("Type step is missing a value");
          await locator.fill(value);
          return ok();
        }

        case "select": {
          const locator = await resolveTargetLocator(page, step, context);
          if (!locator) return fail(`Could not find a dropdown matching "${step.target}"`);
          const value = step.value;
          if (!value) return fail("Select step is missing a value");
          await locator.selectOption({ label: value }).catch(() => locator.selectOption(value));
          return ok();
        }

        case "check": {
          const locator = await resolveTargetLocator(page, step, context);
          if (!locator) return fail(`Could not find a checkbox matching "${step.target}"`);
          await locator.check();
          return ok();
        }

        case "scroll": {
          if (step.target) {
            const locator = await resolveTargetLocator(page, step, context);
            if (locator) {
              await locator.scrollIntoViewIfNeeded();
              return ok();
            }
          }
          await page.mouse.wheel(0, 800);
          return ok();
        }

        case "wait": {
          if (step.target) {
            const locator = await resolveTargetLocator(page, step, context);
            if (locator) {
              await locator.waitFor({ state: "visible" });
              return ok();
            }
          }
          // Last-resort fixed delay only when no target element is given at
          // all — every other wait path uses an explicit condition
          // (waitForSelector via locator.waitFor, waitForLoadState).
          await page.waitForTimeout(1000);
          return ok();
        }

        case "extract":
          return await performExtract(page, step, context);

        case "back": {
          await controller.back();
          return ok();
        }

        case "screenshot":
          return ok();

        default:
          return fail(`Unsupported action "${step.action}"`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.warn(`Step "${step.label}" failed: ${message}`);
      return fail(message);
    }
  },
};
