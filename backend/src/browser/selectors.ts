/**
 * Candidate CSS/text selectors per site and role. The executor tries each
 * candidate in order and uses the first one that resolves to a visible
 * element, which keeps the agent working even if a site tweaks its markup.
 * Every list here is a fallback CHAIN, not a single guess — a site is only
 * considered "unsupported" for a role once every candidate has been tried.
 */
export interface SiteSelectorMap {
  searchInput: string[];
  searchSubmit?: string[];
  /** Container that must appear before we trust "firstResult" is real (not a loading skeleton). */
  resultsContainer?: string[];
  firstResult: string[];
  /** Selectors known to be ads/sponsored — actively skipped when picking the first result. */
  sponsoredSelectors?: string[];
  /** Ordered fallback chain of price selectors, cheapest-to-find first (deal/sale price before MRP/strikethrough price). */
  priceCandidates?: string[];
  titleCandidates?: string[];
  /**
   * URL shape a *search results* page has on this site/engine. If, after
   * submitting a search, the current URL no longer matches this pattern,
   * the site redirected straight to a destination page (e.g. Wikipedia's
   * exact-match redirect) — the executor uses this to skip a now-pointless
   * "click first result" step instead of failing to find one.
   */
  searchUrlPattern?: RegExp;
  /** Rich-content selectors used by extraction pipelines beyond a single price/title, e.g. README, article body. */
  contentCandidates?: string[];
}

export const SITE_SELECTORS: Record<string, SiteSelectorMap> = {
  google: {
    searchInput: ["textarea[name='q']", "input[name='q']"],
    searchSubmit: ["input[name='btnK']", "button[type='submit']"],
    resultsContainer: ["#search", "#rso"],
    // Scoped to #search so Google's ad blocks (#tads/#bottomads, which render
    // outside #search) and the "AI overview" panel are naturally excluded.
    firstResult: [
      "#search #rso a h3",
      "#rso a h3",
      "#search a h3",
      "div.g a h3",
      "#search div.g a",
    ],
    sponsoredSelectors: ["[data-text-ad]", ".uEierd", "#tads a", "#bottomads a"],
    searchUrlPattern: /\/search\?/,
  },
  bing: {
    searchInput: ["textarea#sb_form_q", "input#sb_form_q"],
    resultsContainer: ["#b_results"],
    firstResult: ["li.b_algo h2 a", "#b_results li.b_algo a"],
    sponsoredSelectors: [".b_ad", "li.b_adTop"],
    searchUrlPattern: /\/search\?/,
  },
  duckduckgo: {
    searchInput: ["input[name='q']", "input#searchbox_input"],
    resultsContainer: ["#links", "ol.react-results--main"],
    firstResult: [
      "a[data-testid='result-title-a']",
      "ol.react-results--main a[data-testid='result-title-a']",
      "a.result__a",
    ],
    sponsoredSelectors: ["[data-testid='ad']"],
    searchUrlPattern: /[?&]q=/,
  },
  amazon: {
    searchInput: ["input#twotabsearchtextbox"],
    searchSubmit: ["input#nav-search-submit-button"],
    resultsContainer: ["div.s-main-slot"],
    firstResult: [
      "div[data-component-type='s-search-result'] h2 a",
      "div.s-main-slot div[data-asin]:not([data-asin='']) h2 a",
      "div.s-result-item a.a-link-normal.s-line-clamp-2",
    ],
    sponsoredSelectors: [
      "div[data-component-type='sp-sponsored-result']",
      "div.s-result-item[data-component-type='s-search-result'] span:has-text('Sponsored')",
    ],
    // Fallback chain: deal/sale price first, then generic current price, then MRP/strikethrough as last resort.
    priceCandidates: [
      "div[data-component-type='s-search-result'] .a-price.a-text-price[data-a-strike='false'] .a-offscreen",
      "div[data-component-type='s-search-result'] span.a-price:not(.a-text-price) .a-offscreen",
      "div[data-component-type='s-search-result'] .a-price .a-offscreen",
      "#corePrice_feature_div .a-price .a-offscreen",
      "#priceblock_dealprice",
      "#priceblock_ourprice",
      "#priceblock_saleprice",
      "span.a-price-whole",
    ],
    titleCandidates: [
      "div[data-component-type='s-search-result'] h2 a span",
      "#productTitle",
    ],
    searchUrlPattern: /\/s\?/,
  },
  flipkart: {
    searchInput: ["input[name='q']"],
    resultsContainer: ["div._1YokD2", "div._2kHMtA", "div.DOjaWF"],
    firstResult: [
      "a.CGtC98",
      "a.s1Q9rs",
      "a._2rpwqI",
      "a.wjcEIp",
      "div._1AtVbE a.IRpwTa",
      "a[href*='/p/']",
    ],
    // Fallback chain: current selling price, then "deal"/"offer" price containers, then any rupee-prefixed price node.
    priceCandidates: [
      "div._30jeq3",
      "div.Nx9bqj",
      "div._30jeq3._1_WHN1",
      "div.hl05eU div.Nx9bqj",
      "div[class*='price'] div:has-text('₹')",
    ],
    titleCandidates: ["a.CGtC98", "div._4rR01T", "a.wjcEIp", "div.KzDlHZ"],
    searchUrlPattern: /\/search\?/,
  },
  github: {
    searchInput: ["input[name='q']", "input[placeholder='Search']", "input#query-builder-test"],
    resultsContainer: ["div[data-testid='results-list']", "div.repo-list"],
    firstResult: [
      "a[data-testid='results-list'] a",
      "ul li div a.Link--primary",
      "div[data-testid='results-list'] a[href^='/']",
      "li.repo-list-item a.v-align-middle",
    ],
    contentCandidates: [
      // README rendering on a repo page:
      "article.markdown-body",
      "#readme article",
      // "About" panel:
      "div.BorderGrid-cell p.f4",
      // Repo description fallback:
      "p.f4.my-3",
    ],
    searchUrlPattern: /\/search\?|\/search$/,
  },
  wikipedia: {
    searchInput: ["input#searchInput", "input[name='search']"],
    resultsContainer: ["div.mw-search-results-container", "div.suggestions-results"],
    firstResult: ["div.suggestions-results a", "a.mw-search-result-heading a", "li.mw-search-result a"],
    contentCandidates: [
      // Wikipedia redirects straight to the article for an exact/unique
      // match — "first paragraph" is the real lede, not a search result.
      "div.mw-parser-output > p:not(.mw-empty-elt)",
      "#mw-content-text section",
      "#mw-content-text",
    ],
    // A search-RESULTS page URL looks like /w/index.php?search=... or /wiki/Special:Search.
    // A direct-hit article URL looks like /wiki/<Title> with no "Special:Search".
    searchUrlPattern: /\/w\/index\.php\?search=|Special:Search/,
  },
  stackoverflow: {
    searchInput: ["input[name='q']", "input#search"],
    resultsContainer: ["div.js-search-results"],
    firstResult: ["div.js-search-results a.s-link", "a.question-hyperlink"],
    contentCandidates: ["div.js-post-body", "div.s-prose"],
    searchUrlPattern: /\/search\?/,
  },
  mdn: {
    searchInput: ["input#top-nav-search-input", "input[type='search']"],
    resultsContainer: ["ul.result-list"],
    firstResult: ["a.result-link", "ul.result-list a"],
    contentCandidates: ["article.main-page-content", "div.section-content"],
    searchUrlPattern: /\/search\?/,
  },
  reactdocs: {
    searchInput: ["button#docsearch-input", "input#docsearch-input"],
    firstResult: ["a.DocSearch-Hit-source", "ul#docsearch-list a"],
    contentCandidates: ["main article", "main"],
  },
  npm: {
    searchInput: ["input[name='q']", "input#search"],
    resultsContainer: ["section#main"],
    firstResult: ["section#main a[href^='/package/']"],
    contentCandidates: ["div#readme"],
    searchUrlPattern: /\?q=/,
  },
  youtube: {
    searchInput: ["input#search", "input[name='search_query']"],
    firstResult: ["a#video-title", "ytd-video-renderer a#thumbnail"],
    searchUrlPattern: /\/results\?/,
  },
  reddit: {
    searchInput: ["input[name='q']", "input[type='search']"],
    firstResult: ["a[data-testid='post-title']", "faceplate-tracker a[href^='/r/']"],
    searchUrlPattern: /\/search\/?\?/,
  },
  linkedin: {
    searchInput: ["input[aria-label='Search']"],
    firstResult: ["span.entity-result__title-text a"],
  },
  twitter: {
    searchInput: ["input[data-testid='SearchBox_Search_Input']"],
    firstResult: ["article[data-testid='tweet']"],
  },
  demoqa: {
    searchInput: [],
    firstResult: [],
  },
  generic: {
    searchInput: [
      "input[type='search']",
      "input[name='q']",
      "input[name='search']",
      "input[type='text']",
    ],
    firstResult: ["a"],
  },
};

export function getSiteSelectors(site?: string): SiteSelectorMap {
  const key = (site || "generic").toLowerCase();
  return SITE_SELECTORS[key] || SITE_SELECTORS.generic;
}

/** Generic fallbacks tried for form-style interactions on unknown sites/steps. */
export const GENERIC_FIELD_SELECTORS: Record<string, string[]> = {
  "first name field": ["#firstName", "input[name='firstName']", "input[placeholder*='First' i]"],
  "last name field": ["#lastName", "input[name='lastName']", "input[placeholder*='Last' i]"],
  "email field": ["#userEmail", "input[type='email']", "input[name='email']"],
  "submit button": ["#submit", "button[type='submit']", "button:has-text('Submit')"],
  "first search result": ["#search #rso a h3", "#search a h3", "li.b_algo h2 a", "a[data-testid='result-title-a']"],
};
