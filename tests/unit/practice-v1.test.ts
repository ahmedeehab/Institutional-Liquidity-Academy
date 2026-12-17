/**
 * v1.0 practice and curriculum: quiz assembly and scoring, the FSRS adapter and review queue, search, the practice
 * chunks the compiler writes, the study guide of every concept page, and the quiz, lesson and card writers.
 */

import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getRepositories, IlaDatabase, setDatabaseForTests } from '@/db';
import type { PracticeLibraryChunk, SearchChunk } from '@/content-runtime/library-types';
import { LIBRARY_IDS, SESSIONS_CONCEPT_IDS } from '@/engines/core';
import { assembleQuiz, isTextQuestion, seededShuffle, toInstance } from '@/engines/quiz/assemble';
import { percentOf, scoreTextResponse } from '@/engines/quiz/score';
import { buildSearchIndex, runSearch } from '@/engines/search/search';
import { buildReviewQueue, interleave, nextDueAt } from '@/engines/srs/queue';
import {
  DEFAULT_DECK_SETTINGS,
  intervalLabel,
  nextMemory,
  previewMemory,
  retrievability,
} from '@/engines/srs/scheduler';
import type { SchedulableCard } from '@/engines/srs';
import { studyGuide } from '@/features/concepts/study.server';
import { finishQuizAttempt, logLessonProgress, logPracticeAnswer } from '@/lib/progress-log';
import { allBundles, conceptBundle, libraryIndex } from '../helpers/library';

const T = Date.UTC(2026, 11, 16, 10, 0, 0);
const MINUTE = 60_000;
const DAY = 86_400_000;

const chunkFile = (url: string) => join(process.cwd(), 'public', url);
const practiceLibrary = (id: (typeof LIBRARY_IDS)[number]) =>
  JSON.parse(readFileSync(chunkFile(libraryIndex.practice!.libraries[id]), 'utf8')) as PracticeLibraryChunk;

describe('quiz assembly and scoring', () => {
  const pool = allBundles().flatMap((bundle) => bundle.questions);

  it('assembles only text questions, round-robin across concepts, the same for the same seed', () => {
    const options = { quizId: 'q', title: 'Quiz', mode: 'daily' as const, count: 20, seed: 42, now: T };
    const quiz = assembleQuiz(pool, options);
    expect(quiz.items).toHaveLength(20);
    expect(quiz.items.every((item) => ['single-choice', 'multi-select', 'true-false'].includes(item.type))).toBe(true);
    expect(new Set(quiz.items.map((item) => item.tags.conceptIds[0])).size).toBe(20);
    expect(assembleQuiz(pool, options).items.map((item) => item.instanceId)).toEqual(
      quiz.items.map((item) => item.instanceId),
    );
    expect(assembleQuiz(pool, { ...options, seed: 43 }).items.map((item) => item.instanceId)).not.toEqual(
      quiz.items.map((item) => item.instanceId),
    );
    // Every assembled item keeps its explanation for the review page.
    expect(quiz.items.every((item) => item.explanation.length > 0)).toBe(true);
  });

  it('shuffles options without losing the key, and leaves chart questions out', () => {
    const chart = pool.find((question) => question.type === 'classify-event')!;
    expect(isTextQuestion(chart)).toBe(false);
    const single = pool.find((question) => question.type === 'single-choice')!;
    const instance = toInstance(single, 7)!;
    expect(instance.options.map((option) => option.id).sort()).toEqual(
      single.options.map((option) => option.id).sort(),
    );
    expect(seededShuffle([1, 2, 3, 4, 5], 9)).toEqual(seededShuffle([1, 2, 3, 4, 5], 9));
  });

  it('scores single choice, true or false and multi-select with partial credit', () => {
    const base = toInstance(
      {
        ...pool.find((question) => question.type === 'multi-select')!,
        answer: { type: 'multi-select', optionIds: ['a', 'b'] },
      },
      1,
    )!;
    expect(scoreTextResponse(base, { type: 'multi-select', optionIds: ['a', 'b'] })).toMatchObject({
      score: 1,
      correct: true,
    });
    expect(scoreTextResponse(base, { type: 'multi-select', optionIds: ['a'] })).toMatchObject({
      score: 0.5,
      correct: false,
    });
    expect(scoreTextResponse(base, { type: 'multi-select', optionIds: ['a', 'b', 'c'] }).score).toBe(0.5);
    const tf = toInstance(
      pool.find((question) => question.type === 'true-false')!,
      1,
    )!;
    const key = tf.answerKey.type === 'true-false' ? tf.answerKey.value : true;
    expect(scoreTextResponse(tf, { type: 'true-false', value: key, justificationOptionId: null }).correct).toBe(true);
    expect(scoreTextResponse(tf, { type: 'true-false', value: !key, justificationOptionId: null }).correct).toBe(false);
    expect(percentOf(7, 10)).toBe(70);
  });
});

describe('the FSRS adapter and the review queue', () => {
  it('schedules a good answer further out than again, and keeps memory as plain numbers', () => {
    const preview = previewMemory(null, T);
    expect(preview.again.due).toBeLessThan(preview.good.due);
    expect(preview.good.due).toBeLessThanOrEqual(preview.easy.due);
    const learned = nextMemory(nextMemory(null, 'good', T), 'good', T + 10 * MINUTE);
    expect(learned).toMatchObject({ reps: 2, lapses: 0 });
    expect(typeof learned.due).toBe('number');
    expect(JSON.parse(JSON.stringify(learned))).toEqual(learned);
    const lapsed = nextMemory({ ...learned, state: 'review' }, 'again', learned.due + DAY);
    expect(lapsed.lapses).toBe(1);
    expect(retrievability(learned, learned.due + 30 * DAY)).toBeLessThan(retrievability(learned, learned.due));
    expect(intervalLabel(T, T + 10 * MINUTE)).toBe('10m');
    expect(intervalLabel(T, T + 3 * DAY)).toBe('3d');
  });

  it('orders learning, due reviews and new cards, caps new cards and interleaves concepts', () => {
    const card = (id: string, concept: string, memory: SchedulableCard['memory'], order: number): SchedulableCard => ({
      cardId: id,
      deckId: 'library:liquidity',
      conceptIds: [concept],
      siblingGroup: null,
      memory,
      suspended: false,
      buriedUntil: null,
      curriculumOrder: order,
    });
    const review = { ...nextMemory(null, 'easy', T - 10 * DAY), state: 'review' as const, due: T - DAY };
    const learning = { ...nextMemory(null, 'again', T - MINUTE), due: T - 1 };
    const cards = [
      ...Array.from({ length: 30 }, (_, index) => card(`n${index}`, index < 10 ? 'a' : 'b', null, index)),
      card('r1', 'a', review, 100),
      card('l1', 'b', learning, 101),
      card('future', 'c', { ...review, due: T + DAY }, 102),
    ];
    const plan = buildReviewQueue(cards, { now: T });
    expect(plan.items[0]?.cardId).toBe('l1');
    expect(plan.counts).toEqual({ new: DEFAULT_DECK_SETTINGS.newPerDay, learning: 1, review: 1 });
    expect(plan.items.some((item) => item.cardId === 'future')).toBe(false);
    expect(buildReviewQueue(cards, { now: T, newSeenToday: 15 }).counts.new).toBe(0);
    expect(buildReviewQueue(cards, { now: T, cram: true }).items).toHaveLength(cards.length);
    expect(nextDueAt(cards, T)).toBe(T + DAY);
    const mixed = interleave(
      ['a', 'a', 'a', 'a', 'b', 'b'].map((concept, index) => ({
        cardId: `${index}`,
        deckId: 'd',
        kind: 'new' as const,
        due: T,
        conceptIds: [concept],
      })),
      2,
    );
    expect(mixed.map((item) => item.conceptIds[0]).join('')).toBe('aabaab');
  });
});

describe('practice chunks and search', () => {
  it('ships every concept with its questions, cards, Markdown and recipe, one chunk per library', () => {
    const ids = LIBRARY_IDS.flatMap((library) => practiceLibrary(library).concepts.map((concept) => concept.id));
    expect(ids.sort()).toEqual(libraryIndex.concepts.map((card) => card.id).sort());
    const sessions = practiceLibrary('sessions');
    expect(sessions.concepts.map((concept) => concept.id).sort()).toEqual([...SESSIONS_CONCEPT_IDS].sort());
    for (const concept of sessions.concepts) {
      expect(concept.questions.length, concept.id).toBeGreaterThanOrEqual(5);
      expect(concept.cards.length, concept.id).toBeGreaterThanOrEqual(4);
      expect(concept.md[`question.${concept.questions[0]!.id}.stem`], concept.id).toBeDefined();
      expect(concept.examples, concept.id).toHaveLength(9);
      expect(concept.recipe.id, concept.id).toBe(concept.id);
    }
  });

  it('finds concepts by title, alias and typo, terms and lessons, exact matches first', () => {
    const chunk = JSON.parse(readFileSync(chunkFile(libraryIndex.practice!.search), 'utf8')) as SearchChunk;
    const index = buildSearchIndex(chunk.entries);
    expect(runSearch(index, 'CISD')[0]?.doc.id).toBe('concept:cisd');
    expect(runSearch(index, 'judas swing')[0]?.doc.href).toBe('/concepts/judas-swing/');
    expect(runSearch(index, 'killzone', { types: ['term'] })[0]?.doc.type).toBe('term');
    expect(runSearch(index, 'liquidty nesting').some((match) => match.doc.id === 'concept:liquidity-nesting')).toBe(
      true,
    );
    expect(runSearch(index, 'venom').some((match) => match.doc.type === 'lesson')).toBe(true);
    expect(runSearch(index, '   ')).toEqual([]);
  });
});

describe('the study guide of every concept', () => {
  it('has ten study examples, a narrative, and a sized risk example wherever the clean example has a plan', () => {
    let sized = 0;
    for (const card of libraryIndex.concepts) {
      const guide = studyGuide(conceptBundle(card.id));
      expect(
        guide.examples.map((example) => example.kind),
        card.id,
      ).toEqual([
        'bullish',
        'bearish',
        'consolidation',
        'trending',
        'volatile',
        'failed',
        'trap',
        'multi-timeframe',
        'real-market',
        'risk',
      ]);
      expect(guide.narrative?.steps.length ?? 0, card.id).toBeGreaterThan(2);
      if (guide.risk) {
        sized++;
        // 1% of 10,000; only the smallest tradable size may force more, and then the guide says so.
        if (guide.risk.warnings.length === 0) expect(guide.risk.riskAmount, card.id).toBeLessThanOrEqual(100.01);
        else expect(guide.risk.quantity, card.id).toBeGreaterThan(0);
        expect(guide.risk.reward, card.id).toBeGreaterThan(0);
      }
    }
    expect(sized).toBeGreaterThanOrEqual(150);
  });
});

describe('the quiz, assessment and lesson writers', () => {
  const db = new IlaDatabase('practice-v1-test');
  const context = { profileId: 'p1', zone: 'UTC', goalMinutes: 20 };
  beforeAll(() => setDatabaseForTests(db));
  afterAll(async () => {
    db.close();
    await IlaDatabase.delete('practice-v1-test');
    setDatabaseForTests(null);
  });

  it('saves an assembled quiz with its own items, passes it against the pass mark, and closes a timed-out one', async () => {
    const quiz = assembleQuiz(conceptBundle('cisd').questions, {
      quizId: 'assessment:x',
      title: 'Assessment',
      mode: 'assessment',
      count: 4,
      seed: 3,
      now: T,
      passScore: 70,
    });
    const meta = {
      quizId: 'assessment:x',
      mode: 'assessment' as const,
      title: 'Assessment',
      passScore: 70,
      timeLimitSec: null,
      items: quiz.items,
    };
    for (const [index, item] of quiz.items.entries())
      await logPracticeAnswer(
        context,
        {
          conceptId: 'cisd',
          conceptTitle: 'CISD',
          attemptId: 'a1',
          startedAt: T,
          questions: [],
          questionId: item.instanceId,
          response: { type: 'true-false', value: true, justificationOptionId: null },
          correct: index < 3,
          timeMs: 1000,
          quiz: meta,
        },
        T + index * 1000,
      );
    const attempt = await getRepositories().quizzes.get('a1');
    expect(attempt).toMatchObject({ status: 'finished', mode: 'assessment', quizId: 'assessment:x' });
    expect(attempt?.assembled.items.map((item) => item.instanceId)).toEqual(quiz.items.map((item) => item.instanceId));
    expect(attempt?.result).toMatchObject({ score: 75, passed: true });

    await logPracticeAnswer(context, {
      conceptId: 'cisd',
      conceptTitle: 'CISD',
      attemptId: 'a2',
      startedAt: T,
      questions: [],
      questionId: quiz.items[0]!.instanceId,
      response: { type: 'true-false', value: true, justificationOptionId: null },
      correct: true,
      timeMs: 1000,
      quiz: { ...meta, quizId: 'timed:x', mode: 'timed-exam' },
    });
    await finishQuizAttempt(context, 'a2', T + 60_000);
    expect(await getRepositories().quizzes.get('a2')).toMatchObject({
      status: 'finished',
      result: { score: 25, passed: false },
    });
  });

  it('records a lesson as started once and completed once, keeping checkpoint answers', async () => {
    const input = {
      lessonId: 'cisd',
      moduleId: 'core-ict-models',
      trackId: 'time-sessions-and-delivery-models',
      conceptIds: ['cisd'],
    };
    await logLessonProgress(context, { ...input, action: 'open' }, T);
    await logLessonProgress(context, { ...input, action: 'open', checkpoint: { q1: true } }, T + 1000);
    await logLessonProgress(context, { ...input, action: 'complete' }, T + 2000);
    await logLessonProgress(context, { ...input, action: 'complete' }, T + 3000);
    const record = await getRepositories().lessonProgress.get('p1', 'cisd');
    expect(record).toMatchObject({
      status: 'completed',
      percent: 1,
      completedAt: T + 2000,
      checkpointResults: { q1: true },
    });
    const statements = (await getRepositories().progress.listSince('p1', 0)).filter(
      (event) => event.objectType === 'lesson',
    );
    expect(statements.map((event) => event.verb)).toEqual(['started', 'completed']);
  });
});
