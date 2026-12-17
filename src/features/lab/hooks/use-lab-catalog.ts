'use client';

import { useEffect, useState } from 'react';
import { loadLabInputs, loadLabLibrary } from '@/content-runtime/chunks';
import type { LabChunkIndex } from '@/content-runtime/library-types';
import type { LibraryId } from '@/engines/core';
import { labCatalog, type LabCatalog } from '../lib/rounds';

export type CatalogState =
  | { status: 'loading' }
  | { status: 'ready'; catalog: LabCatalog }
  | { status: 'error'; message: string; retry: () => void };

/** Loads the lab's scenario inputs and the libraries a run draws from (null: nothing to load yet). */
export function useLabCatalog(chunks: LabChunkIndex, libraries: readonly LibraryId[] | null): CatalogState {
  const [attempt, setAttempt] = useState(0);
  const key = libraries ? `${libraries.join(',')}#${attempt}` : '';
  const [settled, setSettled] = useState<{ key: string; catalog: LabCatalog | null; error: string | null }>({
    key: '',
    catalog: null,
    error: null,
  });

  useEffect(() => {
    if (!libraries) return;
    let cancelled = false;
    Promise.all([
      loadLabInputs(chunks.inputs),
      Promise.all(libraries.map((id) => loadLabLibrary(chunks.libraries[id]))),
    ])
      .then(([inputs, loaded]) => {
        if (!cancelled) setSettled({ key, catalog: labCatalog(inputs, loaded), error: null });
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setSettled({ key, catalog: null, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      cancelled = true;
    };
    // The key captures the libraries and retries; the chunk URLs are fixed for the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (settled.key !== key || !libraries) return { status: 'loading' };
  if (settled.catalog) return { status: 'ready', catalog: settled.catalog };
  return {
    status: 'error',
    message: settled.error ?? 'The lab’s content could not be loaded.',
    retry: () => setAttempt((value) => value + 1),
  };
}
