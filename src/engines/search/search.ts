/**
 * Full-text search over the library and the learner's own records, in the browser and offline (MiniSearch). Titles
 * and aliases weigh most; prefix matching finds a word as it is typed and short fuzzy matching forgives typos. All
 * words must match; when nothing does, any word may.
 */

import MiniSearch from 'minisearch';

export interface SearchDoc {
  id: string;
  type: string;
  title: string;
  aliases: string[];
  summary: string;
  keywords: string[];
  href: string;
}

export interface SearchMatch {
  doc: SearchDoc;
  score: number;
  terms: string[];
}

export interface SearchIndex {
  mini: MiniSearch<SearchDoc>;
  docs: Map<string, SearchDoc>;
}

const FIELDS = ['title', 'aliases', 'summary', 'keywords'] as const;

export function buildSearchIndex(docs: readonly SearchDoc[]): SearchIndex {
  const mini = new MiniSearch<SearchDoc>({
    fields: [...FIELDS],
    storeFields: [],
    extractField: (doc, field) => {
      const value = doc[field as keyof SearchDoc];
      return Array.isArray(value) ? value.join(' ') : String(value ?? '');
    },
  });
  const unique = new Map<string, SearchDoc>();
  for (const doc of docs) unique.set(doc.id, doc);
  mini.addAll([...unique.values()]);
  return { mini, docs: unique };
}

export function runSearch(
  index: SearchIndex,
  text: string,
  options: { types?: readonly string[] | null; limit?: number } = {},
): SearchMatch[] {
  const query = text.trim();
  if (query === '') return [];
  const types = options.types && options.types.length > 0 ? new Set(options.types) : null;
  const search = (combineWith: 'AND' | 'OR') =>
    index.mini.search(query, {
      combineWith,
      prefix: true,
      fuzzy: (term) => (term.length > 4 ? 0.2 : false),
      boost: { title: 4, aliases: 3, keywords: 1.5, summary: 1 },
      filter: types ? (result) => types.has(index.docs.get(String(result.id))?.type ?? '') : undefined,
    });
  let results = search('AND');
  if (results.length === 0) results = search('OR');
  const lower = query.toLowerCase();
  return results
    .map((result) => {
      const doc = index.docs.get(String(result.id))!;
      // An exact title or alias match goes first.
      const exact =
        doc.title.toLowerCase() === lower || doc.aliases.some((alias) => alias.toLowerCase() === lower) ? 1000 : 0;
      return { doc, score: result.score + exact, terms: result.terms };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, options.limit ?? 60);
}
