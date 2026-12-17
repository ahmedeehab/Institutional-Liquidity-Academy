/**
 * Ranking for the command palette, kept free of React so it can be unit tested. With no query the
 * sections keep their order (sections marked hideWhenIdle stay hidden); with a query each section
 * keeps its best matches and sections are ordered by their best match.
 */

import { scoreMatches, type MatchCandidate } from '@/lib/text-match';

export interface PaletteEntryBase extends MatchCandidate {
  /** Unique across the palette; used as the cmdk item value. */
  key: string;
}

export interface PaletteSection<E extends PaletteEntryBase> {
  id: string;
  heading: string;
  entries: readonly E[];
  /** Most matches shown while searching. */
  limit?: number;
  /** Long lists (concepts) only appear once the user types. */
  hideWhenIdle?: boolean;
}

export interface RankedSection<E extends PaletteEntryBase> {
  id: string;
  heading: string;
  entries: E[];
}

const DEFAULT_LIMIT = 6;

export function rankSections<E extends PaletteEntryBase>(
  query: string,
  sections: readonly PaletteSection<E>[],
): RankedSection<E>[] {
  const text = query.trim();
  if (text === '') {
    return sections
      .filter((section) => !section.hideWhenIdle && section.entries.length > 0)
      .map(({ id, heading, entries }) => ({ id, heading, entries: [...entries] }));
  }
  return sections
    .map((section, order) => {
      const matches = scoreMatches(text, section.entries, section.limit ?? DEFAULT_LIMIT);
      return {
        id: section.id,
        heading: section.heading,
        entries: matches.map((match) => match.item),
        best: matches[0]?.score ?? 0,
        order,
      };
    })
    .filter((section) => section.entries.length > 0)
    .sort((a, b) => b.best - a.best || a.order - b.order)
    .map(({ id, heading, entries }) => ({ id, heading, entries }));
}
