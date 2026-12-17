/** Text helpers for labels derived from ids, counts and names. */

/** Words that keep their capitalisation when an id is turned into a title. */
const ACRONYMS: Record<string, string> = {
  bos: 'BOS',
  bpr: 'BPR',
  bsl: 'BSL',
  choch: 'CHoCH',
  fvg: 'FVG',
  ict: 'ICT',
  ifvg: 'IFVG',
  mtf: 'MTF',
  mss: 'MSS',
  ny: 'NY',
  ohlc: 'OHLC',
  ote: 'OTE',
  pd: 'PD',
  smt: 'SMT',
  ssl: 'SSL',
};

const LOWERCASE_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'vs']);

/** Compounds written with a hyphen in titles. */
const HYPHENATED: [RegExp, string][] = [
  [/\bBuy Side\b/g, 'Buy-Side'],
  [/\bSell Side\b/g, 'Sell-Side'],
  [/\bMulti Timeframe\b/g, 'Multi-Timeframe'],
  [/\bMulti Liquidity\b/g, 'Multi-Liquidity'],
  [/\bMulti Inducement\b/g, 'Multi-Inducement'],
  [/\bLow Volatility\b/g, 'Low-Volatility'],
  [/\bHigh Volatility\b/g, 'High-Volatility'],
  [/\bInternal to External\b/g, 'Internal-to-External'],
  [/\bExternal to Internal\b/g, 'External-to-Internal'],
];

/** Turns a kebab-case id into a title: "engineered-buy-side-liquidity" → "Engineered Buy-Side Liquidity". */
export function humanizeId(id: string): string {
  const words = id
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word, index) => {
      const lower = word.toLowerCase();
      const acronym = ACRONYMS[lower];
      if (acronym) return acronym;
      if (index > 0 && LOWERCASE_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    });
  let title = words.join(' ');
  for (const [pattern, replacement] of HYPHENATED) title = title.replace(pattern, replacement);
  return title;
}

/** "1 card", "3 cards"; pass the plural for irregular words. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${new Intl.NumberFormat('en').format(count)} ${count === 1 ? singular : plural}`;
}

/** Shortens text to a maximum length, ending with an ellipsis. */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

/** Up to two initials for an avatar: "Sarah Gabr" → "SG", "trader" → "T". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? '') : '';
  return (first + last).toUpperCase();
}

/** Collapses whitespace and trims, for names typed by the user. */
export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
