/**
 * Extracts a numeric value from a raw price string like "₹1,29,900",
 * "Rs. 45,999.00", "$999.99", or "Deal Price: 24,999" — strips currency
 * symbols/labels and thousands separators, keeps the decimal point.
 * Returns null if no plausible number is found.
 */
export function parsePriceToNumber(raw: string): number | null {
  if (!raw) return null;
  // Grab the first run of digits (with optional grouping commas/periods)
  // that looks like a price, e.g. "1,29,900" or "999.99" or "45999".
  const match = raw.match(/(\d[\d,]*\.?\d*)/);
  if (!match) return null;
  const cleaned = match[1].replace(/,/g, "");
  const value = parseFloat(cleaned);
  return Number.isFinite(value) ? value : null;
}

export interface PriceComparisonEntry {
  site: string;
  label: string;
  rawValue: string;
  numericValue: number | null;
  sourceUrl: string;
}

export interface PriceComparisonResult {
  cheapest: PriceComparisonEntry | null;
  mostExpensive: PriceComparisonEntry | null;
  differenceText: string | null;
}

/** Compares a set of extracted price rows and reports the cheapest option and the spread. */
export function comparePrices(entries: PriceComparisonEntry[]): PriceComparisonResult {
  const priced = entries.filter((e) => e.numericValue !== null) as (PriceComparisonEntry & { numericValue: number })[];
  if (priced.length === 0) {
    return { cheapest: null, mostExpensive: null, differenceText: null };
  }

  const sorted = [...priced].sort((a, b) => a.numericValue - b.numericValue);
  const cheapest = sorted[0];
  const mostExpensive = sorted[sorted.length - 1];

  const differenceText =
    priced.length > 1 && mostExpensive.numericValue !== cheapest.numericValue
      ? `${cheapest.site} is cheaper than ${mostExpensive.site} by ${(mostExpensive.numericValue - cheapest.numericValue).toLocaleString()}`
      : null;

  return { cheapest, mostExpensive, differenceText };
}
