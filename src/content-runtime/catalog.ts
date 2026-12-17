/**
 * Read access to the full content manifest, for build-time code: static params, page content, metadata. Client
 * code uses ./nav-catalog, which reads the lean navigation manifest instead, so the full one never ships to the
 * browser.
 */

import generatedManifest from '@/generated/manifest.json';
import type {
  ContentManifest,
  ManifestConcept,
  ManifestLesson,
  ManifestModule,
  ManifestTerm,
  ManifestTrack,
} from './types';

/**
 * The manifest in use: written by the content compiler (npm run content), which merges the compiled
 * concepts and glossary terms into the seed curriculum. Every npm script that needs it runs the compiler first.
 */
export const manifest: ContentManifest = generatedManifest as unknown as ContentManifest;

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;

export function listTracks(): ManifestTrack[] {
  return [...manifest.tracks].sort(byOrder);
}

export function getTrack(trackId: string): ManifestTrack | undefined {
  return manifest.tracks.find((track) => track.id === trackId);
}

export function listModules(trackId: string): ManifestModule[] {
  return manifest.modules.filter((module) => module.trackId === trackId).sort(byOrder);
}

export function getModule(trackId: string, moduleId: string): ManifestModule | undefined {
  return manifest.modules.find((module) => module.trackId === trackId && module.id === moduleId);
}

export function listLessons(trackId: string, moduleId: string): ManifestLesson[] {
  return manifest.lessons.filter((lesson) => lesson.trackId === trackId && lesson.moduleId === moduleId).sort(byOrder);
}

export function getLesson(trackId: string, moduleId: string, lessonId: string): ManifestLesson | undefined {
  return manifest.lessons.find(
    (lesson) => lesson.trackId === trackId && lesson.moduleId === moduleId && lesson.id === lessonId,
  );
}

/** The lessons before and after a lesson within its module, for previous and next links. */
export function lessonNeighbours(
  trackId: string,
  moduleId: string,
  lessonId: string,
): { previous: ManifestLesson | null; next: ManifestLesson | null } {
  const lessons = listLessons(trackId, moduleId);
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  return {
    previous: index > 0 ? (lessons[index - 1] ?? null) : null,
    next: index >= 0 ? (lessons[index + 1] ?? null) : null,
  };
}

export function listConcepts(): ManifestConcept[] {
  return [...manifest.concepts].sort((a, b) => a.title.localeCompare(b.title));
}

export function getConcept(conceptId: string): ManifestConcept | undefined {
  return manifest.concepts.find((concept) => concept.id === conceptId);
}

export function listTerms(): ManifestTerm[] {
  return [...manifest.terms].sort((a, b) => a.term.localeCompare(b.term));
}

export function getTerm(termId: string): ManifestTerm | undefined {
  return manifest.terms.find((term) => term.id === termId);
}
