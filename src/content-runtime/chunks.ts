/**
 * Runtime content chunks: JSON files the compiler writes to public/generated under content-hashed names (the
 * Learning Lab's today; see LabChunkIndex). Fetched once per page and kept in memory; a failed fetch is forgotten
 * so the next call retries. The service worker precaches them, so they also load offline.
 */

import type { LabInputsChunk, LabLibraryChunk, PracticeLibraryChunk, SearchChunk } from './library-types';
import type { GuideCatalog, GuideChunk } from './guide-types';

const loaded = new Map<string, Promise<unknown>>();

export class ChunkError extends Error {
  constructor(
    readonly url: string,
    message: string,
  ) {
    super(message);
    this.name = 'ChunkError';
  }
}

async function fetchJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new ChunkError(url, 'The academy’s content could not be downloaded. Check your connection and try again.');
  }
  if (!response.ok)
    throw new ChunkError(url, `The academy’s content could not be downloaded (${response.status}). Reload the page.`);
  return response.json() as Promise<unknown>;
}

function load<T>(url: string, valid: (value: unknown) => value is T): Promise<T> {
  let entry = loaded.get(url) as Promise<T> | undefined;
  if (!entry) {
    entry = fetchJson(url).then((value) => {
      if (!valid(value)) throw new ChunkError(url, 'The academy’s content is out of date. Reload the page.');
      return value;
    });
    entry.catch(() => loaded.delete(url));
    loaded.set(url, entry);
  }
  return entry;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Scenario inputs and the rubric. */
export function loadLabInputs(url: string): Promise<LabInputsChunk> {
  return load(
    url,
    (value): value is LabInputsChunk =>
      isObject(value) && isObject(value.inputs) && typeof value.generatorVersion === 'string',
  );
}

/** One library's lab concepts with their recipes. */
export function loadLabLibrary(url: string): Promise<LabLibraryChunk> {
  return load(
    url,
    (value): value is LabLibraryChunk =>
      isObject(value) && typeof value.library === 'string' && Array.isArray(value.concepts),
  );
}

/** One library's questions, cards and recipes, for quizzes, flashcards, assessments and the Chart Lab. */
export function loadPracticeLibrary(url: string): Promise<PracticeLibraryChunk> {
  return load(
    url,
    (value): value is PracticeLibraryChunk =>
      isObject(value) && typeof value.library === 'string' && Array.isArray(value.concepts),
  );
}

/** The search index of the library. */
export function loadSearchChunk(url: string): Promise<SearchChunk> {
  return load(url, (value): value is SearchChunk => isObject(value) && Array.isArray(value.entries));
}

/** Forgets every loaded chunk (tests). */
export function clearLoadedChunks(): void {
  loaded.clear();
}

/** The concept catalog and rubric the artifact reports read. */
export function loadGuideCatalog(url: string): Promise<GuideCatalog> {
  return load(url, (value): value is GuideCatalog => isObject(value) && Array.isArray(value.concepts));
}

/** One library's guide chunk: the teaching content, study guides and chart figures for the artifact builder. */
export function loadGuideLibrary(url: string): Promise<GuideChunk> {
  return load(
    url,
    (value): value is GuideChunk =>
      isObject(value) && typeof value.library === 'string' && Array.isArray(value.concepts),
  );
}
