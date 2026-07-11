/**
 * Maps a canonical site key to its home URL, the phrases/aliases that should
 * trigger routing directly to it, and whether it has an in-site search box
 * (vs. being a "just open it" destination like Facebook or Gmail).
 */
export interface SiteEntry {
  key: string;
  homeUrl: string;
  aliases: string[];
  hasSearch: boolean;
  /** If true, the site is a destination only (no in-page search step should be planned). */
  directOnly?: boolean;
}

export const SITE_REGISTRY: SiteEntry[] = [
  { key: "github", homeUrl: "https://github.com", aliases: ["github", "github.com"], hasSearch: true },
  { key: "wikipedia", homeUrl: "https://www.wikipedia.org", aliases: ["wikipedia", "wiki"], hasSearch: true },
  { key: "amazon", homeUrl: "https://www.amazon.in", aliases: ["amazon", "amazon.in", "amazon.com"], hasSearch: true },
  { key: "flipkart", homeUrl: "https://www.flipkart.com", aliases: ["flipkart"], hasSearch: true },
  { key: "stackoverflow", homeUrl: "https://stackoverflow.com", aliases: ["stackoverflow", "stack overflow"], hasSearch: true },
  { key: "mdn", homeUrl: "https://developer.mozilla.org", aliases: ["mdn", "mozilla developer"], hasSearch: true },
  { key: "reactdocs", homeUrl: "https://react.dev", aliases: ["react.dev", "react documentation", "react docs"], hasSearch: true },
  { key: "vercel", homeUrl: "https://vercel.com/blog", aliases: ["vercel"], hasSearch: false },
  { key: "npm", homeUrl: "https://www.npmjs.com", aliases: ["npm", "npmjs"], hasSearch: true },
  { key: "hackernews", homeUrl: "https://news.ycombinator.com", aliases: ["hacker news", "hackernews", "ycombinator"], hasSearch: false },
  { key: "reddit", homeUrl: "https://www.reddit.com", aliases: ["reddit"], hasSearch: true },
  { key: "youtube", homeUrl: "https://www.youtube.com", aliases: ["youtube"], hasSearch: true },
  { key: "googledocs", homeUrl: "https://docs.google.com", aliases: ["google docs", "docs.google.com"], hasSearch: false, directOnly: true },
  { key: "gmail", homeUrl: "https://mail.google.com", aliases: ["gmail"], hasSearch: false, directOnly: true },
  { key: "facebook", homeUrl: "https://www.facebook.com", aliases: ["facebook"], hasSearch: false, directOnly: true },
  { key: "linkedin", homeUrl: "https://www.linkedin.com", aliases: ["linkedin"], hasSearch: true },
  { key: "twitter", homeUrl: "https://x.com", aliases: ["twitter", "x.com", "x dot com"], hasSearch: true },
];

const ALIAS_LOOKUP: [RegExp, SiteEntry][] = SITE_REGISTRY.flatMap((site) =>
  site.aliases.map((alias) => [new RegExp(`\\b${escapeRegExp(alias.trim())}\\b`, "i"), site] as [RegExp, SiteEntry])
);

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const DESTINATION_PREPOSITION = /\b(?:on|in|at|via|using)\s+$/i;

/**
 * Returns every known site mentioned in free text, ranked so a site named
 * as an explicit destination ("search GitHub **on** Wikipedia", "open
 * **on** GitHub") outranks one that's merely mentioned as a bare topic word
 * elsewhere in the sentence — even if the topic word appears earlier. Ties
 * within the same tier fall back to first-appearance order.
 *
 * This is what makes "Find GitHub details on Wikipedia" resolve to
 * Wikipedia (the site to actually search) rather than GitHub (the search
 * topic, which happens to appear earlier in the sentence).
 */
export function detectAllMentionedSites(text: string): SiteEntry[] {
  interface Candidate {
    site: SiteEntry;
    index: number;
    isDestination: boolean;
  }
  const bestBySite = new Map<string, Candidate>();

  for (const [pattern, site] of ALIAS_LOOKUP) {
    const match = text.match(pattern);
    if (!match || match.index === undefined) continue;

    const precedingText = text.slice(0, match.index);
    const isDestination = DESTINATION_PREPOSITION.test(precedingText);

    const existing = bestBySite.get(site.key);
    // Prefer a destination-marked match over a non-destination one for the
    // same site; among equally-ranked matches, prefer the earlier one.
    if (
      !existing ||
      (isDestination && !existing.isDestination) ||
      (isDestination === existing.isDestination && match.index < existing.index)
    ) {
      bestBySite.set(site.key, { site, index: match.index, isDestination });
    }
  }

  return [...bestBySite.values()]
    .sort((a, b) => {
      if (a.isDestination !== b.isDestination) return a.isDestination ? -1 : 1;
      return a.index - b.index;
    })
    .map((c) => c.site);
}

/** Returns the highest-ranked known site mentioned in free text (see detectAllMentionedSites), or null if none match. */
export function detectMentionedSite(text: string): SiteEntry | null {
  return detectAllMentionedSites(text)[0] ?? null;
}

export function getSiteByKey(key?: string): SiteEntry | undefined {
  if (!key) return undefined;
  return SITE_REGISTRY.find((s) => s.key === key.toLowerCase());
}

/** Human-readable list injected into the planner system prompt. */
export function describeSupportedSitesForPrompt(): string {
  return SITE_REGISTRY.map((s) => `${s.key} (${s.homeUrl})`).join(", ");
}
