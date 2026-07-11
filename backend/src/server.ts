import { createApp } from "./app";
import { env, hasActiveProviderKey } from "./config/env";
import { getAIProvider } from "./services/ai";
import { createLogger } from "./utils/logger";

const logger = createLogger("Server");

const app = createApp();

app.listen(env.port, async () => {
  logger.info(`BrowserPilot backend listening on http://localhost:${env.port}`);
  logger.info(`Browser mode: ${env.browser.headless ? "headless" : "headed"}`);

  if (!hasActiveProviderKey()) {
    logger.warn(
      `AI provider: ${env.aiProvider} — no API key set. The heuristic planner will be used for every task.`
    );
    return;
  }

  logger.info(`AI provider: ${env.aiProvider} — verifying key...`);
  try {
    const result = await getAIProvider().verify();
    if (result.ok) {
      logger.info(`✅ ${result.message}`);
    } else {
      logger.error(`❌ ${result.message}`);
      const providerName = env.aiProvider.charAt(0).toUpperCase() + env.aiProvider.slice(1);
      logger.error(
        `❌ ${providerName} API key invalid — every planning/summarization request will fall back to the heuristic planner until this is fixed.`
      );
    }
  } catch (err) {
    logger.error(`❌ Provider verification threw unexpectedly: ${String(err)}`);
  }
});

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection", reason);
});
