/**
 * Word-prefix matching for short in-memory lists (the command palette, filter boxes). Every query
 * word must start a word of the title or of a keyword. Scores favour title matches, matches at the
 * start of the title and shorter titles, so "liq sw" ranks "Liquidity Sweeps" above a page that
 * only mentions sweeps in its description. Full-text search over content uses the search worker.
 */

export interface MatchCandidate {
  title: string;
  keywords?: readonly string[];
}

export interface ScoredMatch<T> {
  item: T;
  score: number;
}

/** Lower-cases and strips accents, so "Señal" matches "senal". */
export function normalizeForMatch(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

/** Splits text into normalised words (letters and digits). */
export function matchWords(text: string): string[] {
  return normalizeForMatch(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');
}

const TITLE_WORD = 3;
const TITLE_EXACT_WORD = 4;
const FIRST_WORD_BONUS = 1;
const KEYWORD_WORD = 1;
const TITLE_PREFIX_BONUS = 5;
const TITLE_EXACT_BONUS = 10;

/** 0 when any query word fails to match; otherwise a positive score (higher is better). */
export function matchScore(query: string, candidate: MatchCandidate): number {
  const tokens = matchWords(query);
  if (tokens.length === 0) return 0;
  const titleWords = matchWords(candidate.title);
  const keywordWords = (candidate.keywords ?? []).flatMap(matchWords);

  let score = 0;
  for (const token of tokens) {
    const titleIndex = titleWords.findIndex((word) => word.startsWith(token));
    if (titleIndex !== -1) {
      score +=
        (titleWords[titleIndex] === token ? TITLE_EXACT_WORD : TITLE_WORD) + (titleIndex === 0 ? FIRST_WORD_BONUS : 0);
    } else if (keywordWords.some((word) => word.startsWith(token))) {
      score += KEYWORD_WORD;
    } else {
      return 0;
    }
  }

  const title = titleWords.join(' ');
  const phrase = tokens.join(' ');
  if (title === phrase) score += TITLE_EXACT_BONUS;
  else if (title.startsWith(phrase)) score += TITLE_PREFIX_BONUS;
  // Among equal matches, shorter titles are closer to what was typed.
  return score + 1 / (1 + titleWords.length);
}

/** Matching items, best first; ties keep their original order. */
export function scoreMatches<T extends MatchCandidate>(
  query: string,
  items: readonly T[],
  limit = Number.POSITIVE_INFINITY,
): ScoredMatch<T>[] {
  return items
    .map((item, index) => ({ item, index, score: matchScore(query, item) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(({ item, score }) => ({ item, score }));
}

/** Matching items, best first. */
export function rankMatches<T extends MatchCandidate>(query: string, items: readonly T[], limit?: number): T[] {
  return scoreMatches(query, items, limit).map((match) => match.item);
}
