/**
 * Client-side catalogue: titles and families for breadcrumbs, the command palette and backups, read from the lean
 * navigation manifest. Every page's JavaScript includes this module, so it must never import the full manifest
 * (`./catalog`), which build-time code uses for static params and page content.
 */

import {
  COMPARISON_PAIR_IDS,
  MARKET_CONDITIONS,
  libraryOfFamily,
  parseLookalikePairId,
  type ComparisonPairId,
  type LibraryId,
  type MarketCondition,
} from '@/engines/core';
import { CONDITION_LABELS } from '@/engines/core/labels';
import generatedNav from '@/generated/nav-manifest.json';
import type { NavManifest } from './types';

export const navManifest: NavManifest = generatedNav as unknown as NavManifest;

/** The content build this page was made with (written into backups). */
export const contentVersion = navManifest.contentVersion;

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;

export function navTracks(): NavManifest['tracks'] {
  return [...navManifest.tracks].sort(byOrder);
}

export function navTrack(trackId: string) {
  return navManifest.tracks.find((track) => track.id === trackId);
}

export function navModule(trackId: string, moduleId: string) {
  return navManifest.modules.find((module) => module.trackId === trackId && module.id === moduleId);
}

/** Hand-written lessons that teach no single concept or condition. */
const WALKTHROUGH_TITLES: Record<string, string> = { 'how-the-academy-works': 'How the academy works' };

/**
 * A lesson's title for breadcrumbs. Lessons are not in the navigation manifest (every page would carry them); a
 * concept lesson shares its concept's id and title, a condition lesson is "condition-<id>".
 */
export function navLesson(trackId: string, moduleId: string, lessonId: string): { title: string } | undefined {
  if (!navModule(trackId, moduleId)) return undefined;
  const concept = navConcept(lessonId);
  if (concept) return { title: concept.title };
  const condition = lessonId.replace(/^condition-/, '');
  if (lessonId.startsWith('condition-') && isMarketCondition(condition)) return { title: CONDITION_LABELS[condition] };
  const walkthrough = WALKTHROUGH_TITLES[lessonId];
  return walkthrough ? { title: walkthrough } : undefined;
}

/** Every concept of both libraries, A to Z. */
export function navConcepts(): NavManifest['concepts'] {
  return [...navManifest.concepts].sort((a, b) => a.title.localeCompare(b.title));
}

export function navConcept(conceptId: string) {
  return navManifest.concepts.find((concept) => concept.id === conceptId);
}

export function navTerm(termId: string) {
  return navManifest.terms.find((term) => term.id === termId);
}

export function navLab(labId: string) {
  return navManifest.labs.find((lab) => lab.id === labId);
}

/** The library that shows a concept (liquidity or price action), or null. */
export function conceptLibrary(conceptId: string): LibraryId | null {
  const concept = navConcept(conceptId);
  return concept ? libraryOfFamily(concept.family) : null;
}

/** "Break of Structure vs Change of Character" for a lookalike pair id whose concepts exist, else null. */
export function lookalikePairLabel(pairId: string): string | null {
  const ids = parseLookalikePairId(pairId);
  if (!ids) return null;
  const [a, b] = ids.map(navConcept);
  return a && b ? `${a.title} vs ${b.title}` : null;
}

export function isMarketCondition(value: string): value is MarketCondition {
  return (MARKET_CONDITIONS as readonly string[]).includes(value);
}

export function isComparisonPair(value: string): value is ComparisonPairId {
  return (COMPARISON_PAIR_IDS as readonly string[]).includes(value);
}
