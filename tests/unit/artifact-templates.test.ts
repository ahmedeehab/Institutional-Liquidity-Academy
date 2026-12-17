/**
 * The 31 artifact templates (Phase 14), built from the compiled guide and practice chunks and from synthetic records:
 * every one yields a valid document that renders to PDF; guides carry the teaching depth (definition, institutional
 * objective, smart money narrative, the ten study examples, the walkthrough and the risk example); reports count what
 * the records hold.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { GuideCatalog, GuideConcept } from '@/content-runtime/guide-types';
import type { PracticeConceptChunk } from '@/content-runtime/library-types';
import type {
  CardStateRecord,
  JournalEntryRecord,
  LessonProgressRecord,
  NoteRecord,
  PlaybookRecord,
  PlaybookVersionRecord,
  QuizAttemptRecord,
  SimSessionRecord,
} from '@/db/records';
import { ARTIFACT_TEMPLATE_IDS, TEMPLATES, type ArtifactTemplateId } from '@/engines/artifacts/catalog';
import { CONCEPT_SETS, defaultConcepts } from '@/engines/artifacts/concept-sets';
import { renderPdf } from '@/engines/artifacts/pdf/render';
import { defaultSettings, DEPTH_PARTS, type ArtifactSettings } from '@/engines/artifacts/settings';
import { documentText } from '@/engines/artifacts/text';
import { DEFAULT_RENDER_OPTIONS, type ArtifactDocument } from '@/engines/artifacts/types';
import { newEntryData } from '@/engines/journal/entry';
import { blankDefinition, customChecklistItem } from '@/engines/playbook/definition';
import type { LearningStatement } from '@/engines/progress/statements';
import type { QuestionInstance } from '@/engines/quiz/types';
import type { BuildContext, BuildData } from '@/features/artifacts/lib/builders/common';
import { buildContext, buildDocument, needsOf } from '@/features/artifacts/lib/generate';
import { EMPTY_RECORDS, type RecordsData } from '@/features/artifacts/lib/sources';
import { artifactsPageData } from '@/features/artifacts/server';
import { ArtifactDocumentSchema } from '@/schemas/artifact';

const NOW = Date.UTC(2026, 11, 16, 17, 0);
const ZONE = 'Africa/Cairo';
const DAY = 86_400_000;
const PROFILE = 'profile-1';

const data = artifactsPageData();
let context: BuildContext;
let catalog: GuideCatalog;
const guides = new Map<string, GuideConcept>();
const practice = new Map<string, PracticeConceptChunk>();
const readChunk = <T>(url: string) => JSON.parse(readFileSync(join(process.cwd(), 'public', url), 'utf8')) as T;

beforeAll(() => {
  for (const url of Object.values(data.guides!))
    for (const concept of readChunk<{ concepts: GuideConcept[] }>(url).concepts) guides.set(concept.id, concept);
  for (const url of Object.values(data.practice!))
    for (const concept of readChunk<{ concepts: PracticeConceptChunk[] }>(url).concepts)
      practice.set(concept.id, concept);
  catalog = readChunk<GuideCatalog>(data.catalog!);
  context = buildContext(catalog, { now: NOW, zone: ZONE, author: 'Ada', goalMinutes: 20 }, data.contentVersion);
});

const available = () => new Set<string>(catalog.concepts.map((concept) => concept.id));
const settingsFor = (templateId: ArtifactTemplateId, patch: Partial<ArtifactSettings> = {}): ArtifactSettings => ({
  ...defaultSettings(templateId, {
    now: NOW,
    zone: ZONE,
    author: 'Ada',
    conceptIds: defaultConcepts(templateId, available()),
  }),
  ...patch,
});

// ---- Synthetic records ------------------------------------------------------------------------------------------

function instance(id: string, conceptId: string): QuestionInstance {
  return {
    instanceId: id,
    questionId: id,
    templateId: null,
    type: 'single-choice',
    stem: `Which pool does **${conceptId}** take?`,
    media: null,
    options: [
      { id: 'a', text: 'The buy stops above the high', feedback: null },
      { id: 'b', text: 'The sell stops below the low', feedback: null },
    ],
    answerKey: { type: 'single-choice', optionId: 'a' },
    tolerance: null,
    explanation: 'Buy-side liquidity rests above highs.',
    revealAnnotationIds: [],
    hints: [],
    tags: {
      conceptIds: [conceptId],
      archetype: null,
      condition: null,
      timeframe: null,
      classification: null,
      difficulty: 2,
      cognitiveLevel: 'remember',
    },
    points: 1,
    timeLimitSec: null,
  };
}

function attempt(id: string, at: number, correct: boolean[]): QuizAttemptRecord {
  const items = correct.map((_, index) =>
    instance(`${id}-q${index}`, index % 2 === 0 ? 'liquidity-sweeps' : 'buy-side-liquidity'),
  );
  const responses = correct.map((right, index) => ({
    instanceId: items[index]!.instanceId,
    response: { type: 'single-choice' as const, optionId: right ? 'a' : 'b' },
    score: right ? 1 : 0,
    points: right ? 1 : 0,
    maxPoints: 1,
    correct: right,
    hintsUsed: 0,
    timeMs: 8000,
    feedback: '',
  }));
  const score = (correct.filter(Boolean).length / correct.length) * 100;
  return {
    id,
    profileId: PROFILE,
    quizId: `daily:${id}`,
    mode: 'daily',
    status: 'finished',
    assembled: {
      quizId: `daily:${id}`,
      mode: 'daily',
      title: 'Daily quiz',
      items,
      timeLimitSec: null,
      passScore: 70,
      shuffle: true,
      feedback: 'immediate',
      assembledAt: at,
    },
    responses,
    result: {
      attemptId: id,
      quizId: `daily:${id}`,
      mode: 'daily',
      score,
      points: correct.filter(Boolean).length,
      maxPoints: correct.length,
      passed: score >= 70,
      items: responses,
      conceptBreakdown: {
        'liquidity-sweeps': { correct: 1, total: 2 },
        'buy-side-liquidity': { correct: correct.filter(Boolean).length - 1, total: correct.length - 2 },
      },
      startedAt: at - 60_000,
      finishedAt: at,
    },
    startedAt: at - 60_000,
    finishedAt: at,
    updatedAt: at,
  };
}

function session(id: string, at: number, netR: number, trades: number): SimSessionRecord {
  return {
    id,
    profileId: PROFILE,
    mode: 'challenge',
    name: `Session ${id}`,
    config: { account: { currency: 'USD', startingBalance: 100_000 } },
    status: 'ended',
    lastSeq: 10,
    snapshot: null,
    result: {
      netR,
      netPnl: netR * 1000,
      trades,
      wins: Math.ceil(trades / 2),
      maxDrawdown: 1200,
      averageProcess: 72,
      challengeStatus: 'passed',
      marketsPlayed: 2,
      endBalance: 101_000,
    },
    endedAt: at,
    createdAt: at - 3_600_000,
    updatedAt: at,
    rev: 1,
    deletedAt: null,
  } as unknown as SimSessionRecord;
}

function trade(id: string, at: number, r: number, playbookId: string | null): JournalEntryRecord {
  const base = newEntryData({ instrument: 'EURUSD', currency: 'USD', at });
  return {
    ...base,
    id,
    profileId: PROFILE,
    status: 'closed',
    closedAt: at + 3_600_000,
    playbookId,
    classification: 'sweep',
    mistakes: r < 0 ? ['moved stop'] : [],
    outcome: { ...base.outcome, rMultiple: r, netPnl: r * 100 },
    createdAt: at,
    updatedAt: at,
    rev: 1,
    deletedAt: null,
  };
}

function records(): RecordsData {
  const definition = {
    ...blankDefinition('London sweep'),
    checklist: [customChecklistItem('c1', 'The London low is swept'), customChecklistItem('c2', 'A gap forms on M5')],
  };
  const playbook: PlaybookRecord = {
    id: 'playbook-1',
    profileId: PROFILE,
    name: 'London sweep',
    status: 'active',
    currentVersion: 1,
    currentVersionId: 'version-1',
    templateId: null,
    tags: [],
    draft: null,
    createdAt: NOW - 30 * DAY,
    updatedAt: NOW - 30 * DAY,
    rev: 1,
    deletedAt: null,
  };
  const version: PlaybookVersionRecord = {
    id: 'version-1',
    playbookId: 'playbook-1',
    profileId: PROFILE,
    version: 1,
    definition,
    changelog: 'First version',
    createdAt: NOW - 30 * DAY,
  };
  const statement = (
    at: number,
    verb: LearningStatement['verb'],
    objectType: LearningStatement['objectType'],
    conceptId: string,
    success: boolean | null,
  ): LearningStatement => ({
    at,
    verb,
    objectType,
    objectId: `${objectType}-${at}`,
    conceptIds: [conceptId],
    result: { score: success === null ? null : success ? 1 : 0, success, durationMs: 9000, response: null },
    context: { source: 'quiz', archetype: null, condition: null, timeframe: null, classification: null },
  });
  const statements: LearningStatement[] = [];
  for (let index = 0; index < 12; index += 1) {
    statements.push(statement(NOW - (index + 1) * DAY, 'viewed', 'concept', 'liquidity-sweeps', null));
    statements.push(
      statement(NOW - (index + 1) * DAY + 1000, 'answered', 'question', 'liquidity-sweeps', index % 4 !== 0),
    );
    statements.push(statement(NOW - (index + 1) * DAY + 2000, 'reviewed', 'card', 'buy-side-liquidity', true));
  }
  const note = (id: string, ownerType: NoteRecord['ownerType'], ownerId: string, body: string): NoteRecord => ({
    id,
    profileId: PROFILE,
    ownerType,
    ownerId,
    body,
    createdAt: NOW - DAY,
    updatedAt: NOW - DAY,
    rev: 1,
    deletedAt: null,
  });
  const cardId = practice.get('liquidity-sweeps')!.cards[0]!.id;
  const cardState = {
    id: `${PROFILE}:${cardId}`,
    profileId: PROFILE,
    cardId,
    deckId: 'library:liquidity',
    memory: {},
    due: NOW + DAY,
    state: 'review',
    suspended: false,
    buriedUntil: null,
    updatedAt: NOW,
  } as unknown as CardStateRecord;
  const lessons = [
    { id: 'l1', profileId: PROFILE, status: 'completed' },
    { id: 'l2', profileId: PROFILE, status: 'in-progress' },
  ] as unknown as LessonProgressRecord[];
  return {
    progress: {
      sources: {
        statements,
        activity: Array.from({ length: 10 }, (_, index) => ({
          day: new Date(NOW - index * DAY).toISOString().slice(0, 10),
          activeMs: (15 + index) * 60_000,
          byArea: { library: (15 + index) * 60_000 },
          goalMinutes: 20,
        })),
        trackingSince: NOW - 40 * DAY,
        attempts: [],
        labRuns: [],
        simSessions: [],
        journal: [],
        reviewNotes: [],
        playbookVersions: 1,
        playbookScans: 0,
        achievements: [{ achievementId: 'first-steps', unlockedAt: NOW - 5 * DAY }],
      },
      stored: [],
    },
    quizzes: [
      attempt('a1', NOW - 3 * DAY, [true, true, false, true]),
      attempt('a2', NOW - DAY, [true, true, true, true]),
    ],
    simSessions: [session('s1', NOW - 4 * DAY, 2.5, 4), session('s2', NOW - 2 * DAY, -1, 2)],
    journal: [
      trade('t1', NOW - 6 * DAY, 2, 'playbook-1'),
      trade('t2', NOW - 5 * DAY, -1, 'playbook-1'),
      trade('t3', NOW - 4 * DAY, 1.5, null),
      trade('t4', NOW - 3 * DAY, -1, 'playbook-1'),
      trade('t5', NOW - 2 * DAY, 3, null),
    ],
    playbooks: [playbook],
    versions: new Map([['playbook-1', [version]]]),
    reviews: [
      note('r1', 'journal-review', 'day:2026-12-15', 'Waited for the **London** sweep.'),
      note('r2', 'journal-review', 'week:2026-W51', 'A patient week.'),
    ],
    conceptNotes: [note('n1', 'concept', 'liquidity-sweeps', 'My own note: wait for the close back inside.')],
    cardStates: [cardState],
    lessons,
  };
}

function build(
  templateId: ArtifactTemplateId,
  settings = settingsFor(templateId),
  recordsData: RecordsData = records(),
): ArtifactDocument {
  const bundle: BuildData = { guides, practice, records: recordsData };
  return buildDocument(templateId, settings, context, bundle);
}

// ---- Tests ----------------------------------------------------------------------------------------------------

describe('artifact templates', () => {
  it('has 31 templates, each with its controls, and concept sets that all exist', () => {
    expect(ARTIFACT_TEMPLATE_IDS).toHaveLength(31);
    for (const [id, set] of Object.entries(CONCEPT_SETS)) {
      expect(TEMPLATES[id as ArtifactTemplateId].controls).toContain('concepts');
      for (const conceptId of set) expect(available().has(conceptId), `${id}: ${conceptId}`).toBe(true);
    }
  });

  it.each(ARTIFACT_TEMPLATE_IDS)('%s builds a valid document that renders to PDF', (templateId) => {
    const document = build(templateId);
    expect(ArtifactDocumentSchema.safeParse(document).success).toBe(true);
    expect(document.templateId).toBe(templateId);
    expect(document.sections.length).toBeGreaterThan(0);
    const pdf = renderPdf(document, { ...DEFAULT_RENDER_OPTIONS, ...(document && settingsFor(templateId).render) });
    expect(Buffer.from(pdf.bytes.slice(0, 8)).toString('latin1')).toBe('%PDF-1.7');
    expect(pdf.pages).toBeGreaterThan(1);
  });

  it('builds every template from empty records without failing', () => {
    for (const templateId of ARTIFACT_TEMPLATE_IDS) {
      const document = build(templateId, settingsFor(templateId), EMPTY_RECORDS);
      expect(ArtifactDocumentSchema.safeParse(document).success, templateId).toBe(true);
    }
  });

  it('teaches every concept in depth: objective, narrative, the ten examples, the walkthrough and the risk example', () => {
    const document = build('silver-bullet-guide', settingsFor('silver-bullet-guide', { parts: DEPTH_PARTS.complete }));
    const titles = document.sections.map((section) => section.title);
    for (const title of [
      'Definition and profile',
      'Institutional objective',
      'Smart money narrative',
      'Mechanics, step by step',
      'Ten study examples',
      'Market conditions',
      'Timeframes',
      'Real-market walkthrough',
      'Risk management example',
      'Model card',
      'Failures, misconceptions and lookalikes',
      'Key points',
      'Practice questions',
      'Flashcards',
      'My notes',
    ])
      expect(titles, title).toContain(title);
    const examples = document.sections.find((section) => section.title === 'Ten study examples')!;
    const table = examples.blocks.find((block) => block.type === 'table');
    expect(table?.type === 'table' && table.rows.map((row) => row[0])).toEqual([
      'Bullish example',
      'Bearish example',
      'Consolidation example',
      'Trending example',
      'Volatile example',
      'Failed example',
      'Trap example',
      'Multi-timeframe example',
      'Real-market example',
      'Risk management example',
    ]);
    expect(document.sections.some((section) => section.blocks.some((block) => block.type === 'figure'))).toBe(true);
    expect(document.sections.at(-1)?.title).toBe('Answer key');
    expect(document.datasets[0]?.id).toBe('flashcards');
  });

  it('puts one chapter per chosen concept, in the chosen order, and the learner’s title and introduction first', () => {
    const settings = settingsFor('fvg-guide', {
      conceptIds: ['balanced-price-range', 'engineered-fair-value-gaps'],
      title: 'My gaps',
      intro: 'Read **this** first.',
    });
    const document = build('fvg-guide', settings);
    expect(document.title).toBe('My gaps');
    const chapters = document.sections.filter((section) => section.level === 1).map((section) => section.title);
    expect(chapters[0]).toBe('Introduction');
    expect(chapters.slice(2, 4)).toEqual([
      guides.get('balanced-price-range')!.title,
      guides.get('engineered-fair-value-gaps')!.title,
    ]);
  });

  it('counts quizzes, trades and simulator sessions in the reports', () => {
    const quiz = build('quiz-report');
    expect(quiz.facts.find((fact) => fact.label === 'Quizzes')?.value).toBe('2');
    expect(quiz.facts.find((fact) => fact.label === 'Accuracy')?.value).toBe('88%');
    expect(documentText(quiz)).toContain('Questions to revise');

    const journal = build('journal-report');
    expect(journal.facts.find((fact) => fact.label === 'Closed trades')?.value).toBe('5');
    expect(journal.facts.find((fact) => fact.label === 'Net R')?.value).toBe('+4.50R');
    expect(journal.datasets[0]?.rows).toHaveLength(5);
    const playbookOnly = build('journal-report', settingsFor('journal-report', { playbookId: 'playbook-1' }));
    expect(playbookOnly.facts.find((fact) => fact.label === 'Closed trades')?.value).toBe('3');

    const simulator = build('simulator-report');
    expect(simulator.facts.find((fact) => fact.label === 'Net result')?.value).toBe('+1.50R');
  });

  it('reports learning progress, and reviews the week with the learner’s own notes', () => {
    const progress = build('progress-report', settingsFor('progress-report'));
    expect(progress.sections.map((section) => section.title)).toEqual(
      expect.arrayContaining(['Summary', 'Mastery', 'What to study next', 'Study time', 'Achievements']),
    );
    expect(progress.datasets[0]?.rows.length).toBe(catalog.concepts.length);
    const week = build(
      'weekly-review',
      settingsFor('weekly-review', {
        period: { ...settingsFor('weekly-review').period, kind: 'week', week: '2026-W51' },
      }),
    );
    const text = documentText(week);
    expect(text).toContain('A patient week.');
    expect(text).toContain('London');
    expect(week.title).toBe('Weekly Review: Week 51');
    const month = build('monthly-review');
    expect(month.sections.some((section) => section.title === 'Goals for next month')).toBe(true);
  });

  it('prints the learner’s playbook and its checklist', () => {
    const document = build('personal-playbook');
    expect(document.title).toBe('London sweep');
    const checklist = document.sections.find((section) => section.title === 'Checklist')!;
    expect(checklist.blocks.find((block) => block.type === 'checklist')).toEqual({
      type: 'checklist',
      items: [
        { text: 'The London low is swept', checked: false },
        { text: 'A gap forms on M5', checked: false },
      ],
    });
    const checklists = build('trading-checklist');
    expect(checklists.sections.some((section) => section.title === 'My playbook: London sweep')).toBe(true);
    expect(checklists.sections.some((section) => section.title === 'The A+ gates')).toBe(true);
  });

  it('filters flashcards to the ones the learner has started', () => {
    const all = build('flashcard-pack');
    const started = build('flashcard-pack', settingsFor('flashcard-pack', { cardSource: 'learning' }));
    expect(all.datasets[0]!.rows.length).toBeGreaterThan(started.datasets[0]!.rows.length);
    expect(started.datasets[0]!.rows).toHaveLength(1);
  });

  it('includes the learner’s concept notes in study notes', () => {
    const notes = build('study-notes', settingsFor('study-notes', { conceptIds: ['liquidity-sweeps'] }));
    expect(documentText(notes)).toContain('My own note: wait for the close back inside.');
  });

  it('bundles guides, notes, a quiz, flashcards and checklists in a learning package', () => {
    const document = build(
      'learning-package',
      settingsFor('learning-package', { packageParts: ['guide', 'notes', 'quiz', 'flashcards', 'checklist'] }),
    );
    const chapters = document.sections.filter((section) => section.level === 1).map((section) => section.title);
    expect(chapters.filter((title) => title.startsWith('Part '))).toEqual([
      'Part 1: Guide',
      'Part 2: Study notes',
      'Part 3: Quiz',
      'Part 4: Flashcards',
      'Part 5: Checklists',
    ]);
    expect(chapters.at(-1)).toBe('Answer key');
  });

  it('reads only the records a template needs', () => {
    expect([...needsOf('liquidity-guide', settingsFor('liquidity-guide')).records]).toEqual([]);
    expect(needsOf('liquidity-guide', settingsFor('liquidity-guide')).guides).toBe(true);
    expect([...needsOf('quiz-report', settingsFor('quiz-report')).records]).toEqual(['quizzes']);
    expect(needsOf('flashcard-pack', settingsFor('flashcard-pack')).practice).toBe(true);
    expect([...needsOf('flashcard-pack', settingsFor('flashcard-pack', { cardSource: 'due' })).records]).toEqual([
      'cards',
    ]);
    expect([...needsOf('weekly-review', settingsFor('weekly-review')).records].sort()).toEqual([
      'journal',
      'playbooks',
      'progress',
      'reviews',
      'simulator',
    ]);
  });
});
