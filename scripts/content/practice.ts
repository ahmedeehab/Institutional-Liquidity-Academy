/**
 * Compiler stage for v1.0: the curriculum (tracks, modules and lessons from content/tracks/curriculum.yaml), the
 * practice chunks the quiz, flashcard and assessment players load from public/generated/practice (questions, cards
 * and their compiled Markdown, one file per library), and the search index the search page and palette load.
 * A module of its own, so build.ts only calls it (review item PE9).
 */

import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CURRICULUM_TRACK_IDS,
  LIBRARY_IDS,
  MARKET_CONDITIONS,
  type LibraryId,
  type MarketCondition,
} from '../../src/engines/core';
import type { ManifestLesson, ManifestModule, ManifestTrack } from '../../src/content-runtime/types';
import type {
  CompiledConceptBundle,
  ConceptCard,
  PracticeChunkIndex,
  PracticeConceptChunk,
  PracticeLibraryChunk,
  SearchChunk,
  SearchEntry,
} from '../../src/content-runtime/library-types';
import type { GlossaryTerm, MarketConditionDefinition } from '../../src/engines/content';
import { mainTake } from '../../src/engines/scenario/transform';

const TEXT_TYPES: string[] = ['single-choice', 'multi-select', 'true-false'];

type Report = (level: 'error' | 'warning', file: string, key: string, message: string) => void;

export interface Curriculum {
  tracks: ManifestTrack[];
  modules: ManifestModule[];
  lessons: ManifestLesson[];
}

/** Walkthrough lessons written by hand (their pages live in the app), by id. */
export const WALKTHROUGH_LESSONS: Record<string, { title: string; minutes: number }> = {
  'how-the-academy-works': { title: 'How the academy works', minutes: 8 },
};

/** The lesson id of a market condition's lesson. */
export const conditionLessonId = (condition: MarketCondition) => `condition-${condition}`;

/**
 * Compiles the curriculum: every library concept in exactly one module (as one lesson), conditions as lessons of the
 * market-conditions track, and the hand-written walkthroughs. Track titles, levels and summaries come from the seed.
 */
export function compileCurriculum(input: {
  raw: unknown;
  file: string;
  report: Report;
  seedTracks: ManifestTrack[];
  bundles: CompiledConceptBundle[];
  conditions: MarketConditionDefinition[];
}): Curriculum | null {
  const { raw, file, report, seedTracks, bundles } = input;
  const record = (value: unknown): Record<string, unknown> | null =>
    typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  const root = record(raw);
  const tracksRaw = record(root?.tracks);
  if (!tracksRaw) {
    report('error', file, 'tracks', 'expected a map of track id to modules');
    return null;
  }
  const byConcept = new Map(bundles.map((bundle) => [bundle.concept.id, bundle]));
  const conditionTitles = new Map(input.conditions.map((condition) => [condition.id, condition.title]));
  const seen = new Map<string, string>();
  const tracks: ManifestTrack[] = [];
  const modules: ManifestModule[] = [];
  const lessons: ManifestLesson[] = [];
  const moduleIds = new Set<string>();

  for (const [trackIndex, trackId] of CURRICULUM_TRACK_IDS.entries()) {
    const seed = seedTracks.find((track) => track.id === trackId);
    const entries = Array.isArray(tracksRaw[trackId]) ? (tracksRaw[trackId] as unknown[]) : null;
    if (!seed || !entries) {
      report('error', file, `tracks.${trackId}`, 'every curriculum track needs a list of modules');
      continue;
    }
    let minutes = 0;
    const trackModules: string[] = [];
    entries.forEach((entry, moduleIndex) => {
      const value = record(entry);
      const id = typeof value?.id === 'string' ? value.id : '';
      const key = `tracks.${trackId}.${moduleIndex}`;
      if (!value || !/^[a-z0-9-]+$/.test(id) || typeof value.title !== 'string' || typeof value.summary !== 'string') {
        report('error', file, key, 'a module needs an id, a title and a summary');
        return;
      }
      if (moduleIds.has(id)) report('error', file, key, `module id "${id}" is used twice`);
      moduleIds.add(id);
      const lessonIds: string[] = [];
      const conceptIds: string[] = [];
      const add = (lesson: Omit<ManifestLesson, 'moduleId' | 'trackId' | 'order' | 'chunk' | 'slug'>) => {
        const owner = seen.get(lesson.id);
        if (owner) {
          report('error', file, key, `lesson "${lesson.id}" is already taught in module "${owner}"`);
          return;
        }
        seen.set(lesson.id, id);
        lessonIds.push(lesson.id);
        minutes += lesson.estimatedMinutes;
        lessons.push({
          ...lesson,
          slug: lesson.id,
          moduleId: id,
          trackId,
          order: lessonIds.length,
          chunk: '',
        });
      };
      const list = (name: string) => (Array.isArray(value[name]) ? (value[name] as unknown[]) : []);
      for (const conceptId of list('concepts')) {
        const bundle = typeof conceptId === 'string' ? byConcept.get(conceptId) : undefined;
        if (!bundle) {
          report('error', file, key, `unknown concept "${String(conceptId)}"`);
          continue;
        }
        conceptIds.push(bundle.concept.id);
        add({
          id: bundle.concept.id,
          title: bundle.concept.title,
          type: 'concept',
          estimatedMinutes: bundle.concept.estimatedMinutes,
        });
      }
      for (const condition of list('conditions')) {
        if (!(MARKET_CONDITIONS as readonly unknown[]).includes(condition)) {
          report('error', file, key, `unknown market condition "${String(condition)}"`);
          continue;
        }
        const conditionId = condition as MarketCondition;
        add({
          id: conditionLessonId(conditionId),
          title: conditionTitles.get(conditionId) ?? conditionId,
          type: 'case-study',
          estimatedMinutes: 6,
        });
      }
      for (const lessonId of list('lessons')) {
        const walkthrough = typeof lessonId === 'string' ? WALKTHROUGH_LESSONS[lessonId] : undefined;
        if (!walkthrough) {
          report('error', file, key, `unknown walkthrough lesson "${String(lessonId)}"`);
          continue;
        }
        add({
          id: lessonId as string,
          title: walkthrough.title,
          type: 'walkthrough',
          estimatedMinutes: walkthrough.minutes,
        });
      }
      if (lessonIds.length === 0) report('error', file, key, `module "${id}" teaches nothing`);
      trackModules.push(id);
      modules.push({
        id,
        trackId,
        slug: id,
        title: value.title,
        summary: value.summary,
        order: moduleIndex + 1,
        lessonIds,
        conceptIds,
      });
    });
    tracks.push({
      ...seed,
      order: trackIndex + 1,
      moduleIds: trackModules,
      estimatedHours: Math.round((minutes / 60) * 10) / 10,
    });
  }
  for (const bundle of bundles)
    if (!seen.has(bundle.concept.id))
      report('error', file, bundle.concept.id, `concept "${bundle.concept.id}" is not taught in any module`);
  return { tracks, modules, lessons };
}

function writeHashed(outDir: string, publicPath: string, name: string, value: unknown): string {
  const json = JSON.stringify(value);
  const hash = createHash('sha256').update(json).digest('hex').slice(0, 12);
  const file = `${name}.${hash}.json`;
  writeFileSync(join(outDir, file), json);
  return `${publicPath}/${file}`;
}

/** Plain text from the house Markdown: directives keep their label, emphasis and code marks go. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/:(?:concept|term)\[([^\]]*)\]\{[^}]*\}/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Writes the practice chunks (one per library: every concept's questions, cards and their compiled Markdown) and the
 * search index (concepts, lessons, glossary terms, comparisons, conditions, labs and pages).
 */
export function writePracticeChunks(
  outDir: string,
  publicPath: string,
  data: {
    bundles: CompiledConceptBundle[];
    cards: ConceptCard[];
    glossary: GlossaryTerm[];
    lookalikes: { id: string; a: string; b: string }[];
    conditions: MarketConditionDefinition[];
    curriculum: Curriculum | null;
    labs: { id: string; title: string; summary: string }[];
    pages: { title: string; description: string; href: string }[];
  },
): PracticeChunkIndex {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const bundles = new Map(data.bundles.map((bundle) => [bundle.concept.id, bundle]));
  let questions = 0;
  let textQuestions = 0;
  let cardCount = 0;
  const library = (id: LibraryId): PracticeLibraryChunk => ({
    library: id,
    concepts: data.cards
      .filter((card) => card.library === id)
      .map((card): PracticeConceptChunk => {
        const bundle = bundles.get(card.id)!;
        const md = Object.fromEntries(
          Object.entries(bundle.md).filter(([key]) => key.startsWith('question.') || key.startsWith('card.')),
        );
        questions += bundle.questions.length;
        textQuestions += bundle.questions.filter((question) => TEXT_TYPES.includes(question.type)).length;
        cardCount += bundle.cards.length;
        return {
          id: card.id,
          title: card.title,
          family: card.family,
          library: id,
          questions: bundle.questions,
          cards: bundle.cards,
          md,
          recipe: bundle.recipe,
          mainTakeId: mainTake(bundle.recipe.events)?.id ?? null,
          examples: bundle.concept.examples,
          grading: bundle.grading
            ? { upgrades: bundle.grading.upgrades, requires: bundle.grading.requires, windows: bundle.grading.windows }
            : null,
        };
      }),
  });
  const libraries = Object.fromEntries(
    LIBRARY_IDS.map((id) => [id, writeHashed(outDir, publicPath, id, library(id))]),
  ) as Record<LibraryId, string>;

  const conceptTitle = new Map(data.cards.map((card) => [card.id, card.title]));
  const entries: SearchEntry[] = [
    ...data.cards.map((card): SearchEntry => ({
      id: `concept:${card.id}`,
      type: 'concept',
      title: card.title,
      aliases: card.aliases,
      summary: plainText(card.summary),
      keywords: [card.family, card.library ?? '', card.classification],
      href: `/concepts/${card.id}/`,
    })),
    ...(data.curriculum?.lessons ?? []).map((lesson): SearchEntry => ({
      id: `lesson:${lesson.id}`,
      type: 'lesson',
      title: lesson.title,
      aliases: [],
      summary: data.curriculum?.modules.find((module) => module.id === lesson.moduleId)?.title ?? 'Lesson',
      keywords: [lesson.trackId, lesson.moduleId, lesson.type],
      href: `/learn/${lesson.trackId}/${lesson.moduleId}/${lesson.id}/`,
    })),
    ...data.glossary.map((term): SearchEntry => ({
      id: `term:${term.id}`,
      type: 'term',
      title: term.term,
      aliases: [...term.aliases, ...(term.abbreviation ? [term.abbreviation] : [])],
      summary: plainText(term.definition),
      keywords: [],
      href: `/glossary/${term.id}/`,
    })),
    ...data.lookalikes.map((pair): SearchEntry => ({
      id: `comparison:${pair.id}`,
      type: 'comparison',
      title: `${conceptTitle.get(pair.a) ?? pair.a} vs ${conceptTitle.get(pair.b) ?? pair.b}`,
      aliases: [],
      summary: 'Side-by-side comparison of two concepts that are easy to confuse.',
      keywords: [pair.a, pair.b],
      href: `/compare/${pair.id}/`,
    })),
    ...data.conditions.map((condition): SearchEntry => ({
      id: `condition:${condition.id}`,
      type: 'condition',
      title: condition.title,
      aliases: [],
      summary: plainText(condition.summary),
      keywords: ['market condition'],
      href: `/conditions/${condition.id}/`,
    })),
    ...data.labs.map((lab): SearchEntry => ({
      id: `lab:${lab.id}`,
      type: 'lab',
      title: lab.title,
      aliases: [],
      summary: plainText(lab.summary),
      keywords: ['learning lab', 'pattern recognition'],
      href: `/lab/${lab.id}/`,
    })),
    ...data.pages.map((page): SearchEntry => ({
      id: `page:${page.href}`,
      type: 'page',
      title: page.title,
      aliases: [],
      summary: page.description,
      keywords: [],
      href: page.href,
    })),
  ];
  const search: SearchChunk = { entries };
  return {
    libraries,
    search: writeHashed(outDir, publicPath, 'search', search),
    counts: { questions, textQuestions, cards: cardCount, searchEntries: entries.length },
  };
}
