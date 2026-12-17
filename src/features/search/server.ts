/** Build-time data for the search page: where the search index chunk lives. */

import { libraryIndex } from '@/content-runtime/library.server';

export function searchPageData(): { searchUrl: string | null } {
  return { searchUrl: libraryIndex().practice?.search ?? null };
}
