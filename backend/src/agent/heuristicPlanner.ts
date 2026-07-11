import { TaskPlan, TaskStep } from "../types";
import { newId } from "../utils/id";
import { detectAllMentionedSites, SiteEntry } from "../browser/siteRegistry";

let stepCounter = 0;

function step(partial: Omit<TaskStep, "id" | "order" | "status" | "attempts">): TaskStep {
  return {
    id: newId("step"),
    order: stepCounter++,
    status: "pending",
    attempts: 0,
    ...partial,
  };
}

const SEARCH_INTENT_WORDS = /\b(search|find|look\s?up|compare|check|get|show)\b/i;

function stripLeadingFillers(input: string): string {
  const leadingFillers = [
    /^(can|could|would)\s+you\s+/i,
    /^please\s+/i,
    /^i\s+(want|need|would like)\s+to\s+/i,
    /^(check|find|search(\s+for)?|look\s?up|get|show me|tell me)\s+/i,
    /^for\s+/i,
  ];
  let text = input;
  let changed = true;
  let guard = 0;
  while (changed && guard < 6) {
    changed = false;
    guard++;
    for (const re of leadingFillers) {
      if (re.test(text)) {
        text = text.replace(re, "").trim();
        changed = true;
      }
    }
  }
  return text;
}

/**
 * Strips conversational filler ("can you", "please check the price of", …)
 * down to the actual intent, instead of literally searching the user's raw
 * sentence. "Can you check the price of iPhone 16 in Google?" → "iPhone 16 price".
 */
function cleanIntentQuery(promptRaw: string): string {
  let text = stripLeadingFillers(promptRaw.trim());

  const priceOfMatch = text.match(/^(?:the\s+)?price\s+of\s+(.+)$/i);
  if (priceOfMatch) text = `${priceOfMatch[1]} price`;

  // Drop engine mentions like "on Google" / "in Bing" wherever they appear —
  // word-bounded and non-greedy, so it can't swallow real query text that
  // happens to follow it (e.g. "search on Google for Python tutorials" must
  // keep "Python tutorials", not lose it to a runaway ".*$" match).
  text = text.replace(/\b(?:in|on|using|via|from)\s+(?:google|bing|duckduckgo)\b/gi, " ");

  // Removing a mid-sentence engine mention can expose a new leading filler
  // word (e.g. "...on Google for Python tutorials" → "for Python tutorials"
  // after the line above) — strip fillers once more.
  text = stripLeadingFillers(text.trim());

  text = text.replace(/\s*\bfor me\b\s*/i, " ").replace(/\?+$/, "").trim();

  return text.replace(/\s{2,}/g, " ").trim() || promptRaw.trim();
}

/** Removes a site's own name/aliases from a query string once routing has captured it. */
function stripSiteMentions(text: string, sites: SiteEntry[]): string {
  let out = text;
  for (const site of sites) {
    for (const alias of site.aliases) {
      out = out.replace(new RegExp(`\\b${alias.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "");
    }
  }
  return out.replace(/\s{2,}/g, " ").trim();
}

function extractProductQuery(prompt: string, sites: SiteEntry[]): string {
  const cleaned = prompt
    .replace(/compare/gi, "")
    .replace(/prices?/gi, "")
    .replace(/\bon\b.*$/i, "")
    .replace(/\bacross\b.*$/i, "")
    .trim();
  const withoutSites = stripSiteMentions(cleaned, sites);
  return withoutSites || cleanIntentQuery(prompt);
}

/**
 * Builds a fully-formed TaskPlan from known task patterns without calling
 * an AI provider at all. Used when no AI provider key is configured, or as
 * a resilient fallback if the AI planning call fails. Prefers direct
 * navigation to a named site over Google, and only falls through to the
 * multi-engine web search chain for genuinely general queries.
 */
export function buildHeuristicPlan(promptRaw: string): TaskPlan {
  stepCounter = 0;
  const prompt = promptRaw.trim();
  const lower = prompt.toLowerCase();
  const steps: TaskStep[] = [];

  const isComparison = lower.includes("compare") && (lower.includes("price") || lower.includes("vs"));
  const isForm = lower.includes("form") || lower.includes("contact");
  const isWeather = lower.includes("weather");
  const mentionedSites = detectAllMentionedSites(prompt);

  // ── Multi-site price comparison ──────────────────────────────────────
  if (isComparison) {
    let sites = mentionedSites.filter((s) => s.hasSearch);
    if (sites.length === 0) {
      sites = detectAllMentionedSites("amazon flipkart"); // sensible default pair
    }
    sites = sites.slice(0, 3);
    const query = extractProductQuery(prompt, sites);

    for (const site of sites) {
      steps.push(step({ action: "navigate", label: `Open ${site.key}`, target: site.homeUrl, site: site.key }));
      steps.push(step({ action: "search", label: `Search "${query}" on ${site.key}`, value: query, site: site.key }));
      steps.push(step({ action: "extract", label: `Extract top ${site.key} result`, extractionGoal: "price", site: site.key }));
    }
    steps.push(step({ action: "summarize", label: "Compare prices and summarize" }));
    return { goal: `Compare "${query}" prices`, steps, aiGenerated: false };
  }

  // ── Demo contact form ────────────────────────────────────────────────
  if (isForm) {
    const url = "https://demoqa.com/automation-practice-form";
    steps.push(step({ action: "navigate", label: "Open demo contact form", target: url, site: "demoqa" }));
    steps.push(step({ action: "type", label: "Fill first name", target: "first name field", value: "Alex", site: "demoqa" }));
    steps.push(step({ action: "type", label: "Fill last name", target: "last name field", value: "Rivera", site: "demoqa" }));
    steps.push(step({ action: "type", label: "Fill email", target: "email field", value: "alex.rivera@example.com", site: "demoqa" }));
    steps.push(step({ action: "click", label: "Submit form", target: "submit button", site: "demoqa" }));
    steps.push(step({ action: "extract", label: "Confirm submission success", extractionGoal: "confirmation", site: "demoqa" }));
    steps.push(step({ action: "summarize", label: "Summarize form submission" }));
    return { goal: "Fill and submit a demo contact form", steps, aiGenerated: false };
  }

  // ── Weather (no dedicated site — goes through the resilient search chain) ─
  if (isWeather) {
    const location = prompt.replace(/search/gi, "").replace(/weather/gi, "").replace(/\bin\b/gi, "").trim() || "current location";
    steps.push(step({ action: "search", label: `Search weather in ${location}`, value: `weather in ${location}` }));
    steps.push(step({ action: "extract", label: "Extract weather summary", extractionGoal: "weather" }));
    steps.push(step({ action: "summarize", label: "Summarize weather" }));
    return { goal: `Weather in ${location}`, steps, aiGenerated: false };
  }

  // ── A known site was named explicitly → route directly, skip Google ──
  if (mentionedSites.length > 0) {
    const site = mentionedSites[0];
    const remainder = stripSiteMentions(cleanIntentQuery(prompt), [site]).replace(/\s+(?:on|in|at|via|using)\s*$/i, "").trim();
    const wantsSearch = site.hasSearch && SEARCH_INTENT_WORDS.test(prompt) && remainder.length > 0;

    if (!wantsSearch) {
      // "Open Facebook" / "Open GitHub" — just open it, no search.
      steps.push(step({ action: "navigate", label: `Open ${site.key}`, target: site.homeUrl, site: site.key }));
      if (!site.directOnly) {
        steps.push(step({ action: "extract", label: "Read page content", extractionGoal: "summary", site: site.key }));
        steps.push(step({ action: "summarize", label: "Summarize findings" }));
      }
      return { goal: `Open ${site.key}`, steps, aiGenerated: false };
    }

    steps.push(step({ action: "navigate", label: `Open ${site.key}`, target: site.homeUrl, site: site.key }));
    steps.push(step({ action: "search", label: `Search "${remainder}" on ${site.key}`, value: remainder, site: site.key }));

    if (site.key === "github") {
      steps.push(step({ action: "extract", label: "Extract top repositories", extractionGoal: "table", site: site.key }));
    } else {
      steps.push(step({ action: "click", label: "Open top result", target: "first search result", site: site.key }));
      steps.push(step({ action: "extract", label: "Read page content", extractionGoal: "summary", site: site.key }));
    }
    steps.push(step({ action: "summarize", label: "Summarize findings" }));
    return { goal: `Search ${site.key} for "${remainder}"`, steps, aiGenerated: false };
  }

  // ── Genuinely general query → resilient Google→DuckDuckGo→Bing chain ─
  const query = cleanIntentQuery(prompt);
  steps.push(step({ action: "search", label: `Search "${query}"`, value: query }));
  steps.push(step({ action: "click", label: "Open top result", target: "first search result" }));
  steps.push(step({ action: "extract", label: "Read page content", extractionGoal: "summary" }));
  steps.push(step({ action: "summarize", label: "Summarize findings" }));

  return { goal: query, steps, aiGenerated: false };
}
