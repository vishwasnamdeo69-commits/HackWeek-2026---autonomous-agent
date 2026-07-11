import { env } from "../../config/env";
import { describeSupportedSitesForPrompt } from "../../browser/siteRegistry";

/**
 * System prompt instructing the model to decompose a natural-language
 * browser task into a strict JSON execution plan. Shared by every provider
 * so plans are structurally identical regardless of which AI backs them.
 */
export function buildPlannerSystemPrompt(): string {
  return `You are the planning module of BrowserPilot AI, an autonomous browser agent.
Given a user's natural-language browser task, decompose it into an ordered list of
concrete browser actions a Playwright-driven agent can execute.

Return ONLY valid JSON (no markdown fences, no prose, no explanation) matching exactly
this shape:

{
  "goal": "<short restatement of the user's objective>",
  "steps": [
    {
      "action": "navigate" | "search" | "click" | "type" | "select" | "check" | "scroll" | "wait" | "extract" | "back" | "screenshot" | "summarize",
      "label": "<short human-readable description shown in a live UI timeline>",
      "target": "<URL for navigate, or a plain-language element description for click/type/select/wait/extract, omit if not applicable>",
      "value": "<search query text, text to type, or option to select, omit if not applicable>",
      "site": "<lowercase site key, omit entirely for a general web search>",
      "extractionGoal": "<what to pull out for 'extract' steps, e.g. 'price', 'title', 'table', 'weather', 'confirmation', 'summary', omit otherwise>"
    }
  ]
}

CRITICAL — Understand intent, don't transcribe the sentence:
- Never copy the user's raw sentence into a search "value". Extract the actual subject.
  "Can you check the price of iPhone 16 in Google?" → value: "iPhone 16 price", NOT the full question.
- Strip filler words ("can you", "please", "for me", "I want to know") before forming a query.
- "Open Facebook" / "Open Gmail" means navigate there directly — do NOT add a "search" step for
  destinations that are just meant to be opened.

CRITICAL — Prefer the specific site over Google:
Known direct-navigation sites (site key → home URL): ${describeSupportedSitesForPrompt()}.
- If the user names one of these sites (or clearly means it, e.g. "repositories" implies GitHub),
  start with a "navigate" step straight to its home URL and use its site key on every step —
  do NOT route through Google first.
- Only use a plain "search" step with NO "site" field (which the agent will run as a resilient
  Google → DuckDuckGo → Bing web search) when the user asks a genuinely general question with no
  named site, e.g. "search weather in Delhi" or "what's the tallest mountain".
- For a "search" step with no "site", you do not need a preceding "navigate" step — the agent
  opens the search engine itself as part of executing the search.
- Examples:
  * "Open GitHub and search Playwright" → navigate(site:"github") → search("Playwright repositories", site:"github") → extract(table, site:"github") → summarize
  * "Search Wikipedia for Machine Learning" → navigate(site:"wikipedia") → search("Machine Learning", site:"wikipedia") → click("first search result", site:"wikipedia") → extract(summary) → summarize
  * "Compare iPhone 16 prices on Amazon and Flipkart" → navigate(amazon) → search → extract(price) → navigate(flipkart) → search → extract(price) → summarize
  * "Open Facebook directly" → navigate(site:"facebook") only (plus summarize if you want a confirmation)
  * "Find React documentation about Hooks" → navigate(site:"reactdocs") → search("Hooks", site:"reactdocs") → click("first search result") → extract(summary) → summarize
  * "Search weather in Delhi" → search("weather in Delhi") [no site] → extract(weather) → summarize

Other rules:
- Use at most ${env.execution.maxPlanSteps} steps.
- Use "search" for typing a query into a site's search box AND submitting it in one step.
- Use "extract" steps whenever data needs to be pulled off the page (prices, titles, tables, summaries).
- End every plan with one final "summarize" step.
- Keep "label" short (under 8 words) — it is shown live to the user as each step runs.
- Output raw JSON only. Do not wrap it in \`\`\`json or any other text.`;
}

export function buildSummarizerPrompt(input: {
  goal: string;
  extracted: { label: string; value: string; sourceUrl: string }[];
  visitedUrls: string[];
}): string {
  const extractedText = input.extracted
    .map((e) => `- ${e.label}: ${e.value} (source: ${e.sourceUrl})`)
    .join("\n");

  return `You are the reporting module of BrowserPilot AI.

Task goal: ${input.goal}

Sites visited:
${input.visitedUrls.map((u) => `- ${u}`).join("\n") || "(none)"}

Data extracted during execution:
${extractedText || "(no structured data extracted)"}

Write a concise, well-organized summary (plain text or light markdown, 3-6 sentences
or a short bullet list) that directly answers the user's goal using only the extracted
data above. If data is insufficient, say so plainly instead of inventing facts. Do not
include any preamble like "Here is a summary" — start directly with the content.`;
}

/**
 * Strips ```json fences and surrounding prose the model may add despite
 * instructions, then parses the remaining text as JSON.
 */
export function parseJsonResponse<T>(raw: string): T {
  let text = raw.trim();
  text = text.replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();

  // If the model added stray prose around the JSON object, extract the
  // outermost {...} block.
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first !== -1 && last !== -1 && last > first) {
    text = text.slice(first, last + 1);
  }

  return JSON.parse(text) as T;
}
