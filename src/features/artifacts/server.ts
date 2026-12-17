/** Build-time data for the artifact builder: the content version and where its runtime chunks are. Server only. */

import { libraryIndex } from '@/content-runtime/library.server';
import type { ArtifactsPageData } from './types';

export function artifactsPageData(): ArtifactsPageData {
  const index = libraryIndex();
  return {
    contentVersion: index.contentVersion,
    guides: index.guides?.libraries ?? null,
    catalog: index.guides?.catalog ?? null,
    practice: index.practice?.libraries ?? null,
  };
}
