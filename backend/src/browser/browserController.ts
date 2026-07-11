import { chromium, Browser, BrowserContext, Page } from "playwright";
import { env } from "../config/env";
import { BrowserState } from "../types";
import { createLogger } from "../utils/logger";

const logger = createLogger("BrowserController");

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

/**
 * Owns a single Playwright browser/context/page for one task run. Created
 * fresh per task so concurrent tasks never share browser state.
 */
export class BrowserController {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private visited: string[] = [];
  private headed = false;

  async launch(): Promise<void> {
    this.headed = !env.browser.headless;
    this.browser = await chromium.launch({ headless: env.browser.headless });
    this.context = await this.browser.newContext({
      viewport: { width: 1360, height: 860 },
      userAgent: USER_AGENT,
    });
    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(env.browser.actionTimeoutMs);
    this.page.setDefaultNavigationTimeout(env.browser.navTimeoutMs);
    logger.info(`Browser launched (headless=${env.browser.headless})`);
  }

  isHeaded(): boolean {
    return this.headed;
  }

  getPage(): Page {
    if (!this.page) throw new Error("BrowserController.launch() must be called before use");
    return this.page;
  }

  async goto(url: string): Promise<void> {
    const page = this.getPage();
    await page.goto(url, { waitUntil: "domcontentloaded" });
    this.visited.push(page.url());
  }

  async back(): Promise<void> {
    const page = this.getPage();
    await page.goBack({ waitUntil: "domcontentloaded" });
  }

  getVisitedUrls(): string[] {
    return [...new Set(this.visited)];
  }

  /**
   * CAPTCHA recovery (Priority 4): if we're currently running headless and
   * hit a CAPTCHA, a human can't solve it — there's nothing to click. This
   * relaunches the SAME session (cookies/localStorage carried over via
   * Playwright's storageState) in a headed window pointed at the same URL,
   * so the task can continue from where it paused instead of dying. Returns
   * false if a headed relaunch isn't possible in this environment (e.g. no
   * display available) so the caller can fall back to just notifying the
   * user clearly instead of throwing.
   */
  async relaunchHeaded(): Promise<boolean> {
    if (this.headed) return true; // already headed, nothing to do

    const page = this.getPage();
    const currentUrl = page.url();
    let storageState: Awaited<ReturnType<BrowserContext["storageState"]>> | null = null;

    try {
      storageState = await this.context!.storageState();
    } catch (err) {
      logger.warn("Could not capture session state before headed relaunch", err);
    }

    try {
      const oldBrowser = this.browser;
      const oldContext = this.context;

      const newBrowser = await chromium.launch({ headless: false });
      const newContext = await newBrowser.newContext({
        viewport: { width: 1360, height: 860 },
        userAgent: USER_AGENT,
        ...(storageState ? { storageState } : {}),
      });
      const newPage = await newContext.newPage();
      newPage.setDefaultTimeout(env.browser.actionTimeoutMs);
      newPage.setDefaultNavigationTimeout(env.browser.navTimeoutMs);
      await newPage.goto(currentUrl, { waitUntil: "domcontentloaded" }).catch(() => undefined);

      this.browser = newBrowser;
      this.context = newContext;
      this.page = newPage;
      this.headed = true;

      await safeCloseOldSession(oldContext, oldBrowser);

      logger.info(`Relaunched browser in headed mode at ${currentUrl} — same session carried over`);
      return true;
    } catch (err) {
      logger.error("Headed relaunch failed — this environment likely has no display available", err);
      return false;
    }
  }

  /** Brings the current tab to the front — the closest Playwright equivalent of OS-level window focus. */
  async bringToFront(): Promise<void> {
    try {
      await this.getPage().bringToFront();
    } catch (err) {
      logger.warn("bringToFront failed", err);
    }
  }

  /** Captures the current page as a base64 JPEG data URL for the live preview panel. */
  async captureState(loading = false): Promise<BrowserState> {
    const page = this.getPage();
    let screenshotBase64: string | undefined;
    try {
      const buffer = await page.screenshot({ type: "jpeg", quality: 60 });
      screenshotBase64 = `data:image/jpeg;base64,${buffer.toString("base64")}`;
    } catch (err) {
      logger.warn("Screenshot capture failed", err);
    }
    return {
      url: page.url(),
      title: await page.title().catch(() => ""),
      screenshotBase64,
      loading,
    };
  }

  async close(): Promise<void> {
    try {
      await this.page?.close();
      await this.context?.close();
      await this.browser?.close();
    } catch (err) {
      logger.warn("Error while closing browser", err);
    } finally {
      this.page = null;
      this.context = null;
      this.browser = null;
      logger.info("Browser closed");
    }
  }
}

async function safeCloseOldSession(context: BrowserContext | null, browser: Browser | null): Promise<void> {
  try {
    await context?.close();
    await browser?.close();
  } catch {
    // best-effort — the new session is already live, an old-handle close
    // failure shouldn't affect execution
  }
}
