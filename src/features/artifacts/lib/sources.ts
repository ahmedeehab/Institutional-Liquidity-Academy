/**
 * What the artifact templates read: the guide and practice chunks of the libraries a document needs (fetched once,
 * then cached by the service worker for offline use) and the learner's own records from IndexedDB.
 */

import { getRepositories } from '@/db/client';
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
import { loadGuideLibrary, loadPracticeLibrary } from '@/content-runtime/chunks';
import { navTracks } from '@/content-runtime/nav-catalog';
import type { GuideConcept } from '@/content-runtime/guide-types';
import type { PracticeConceptChunk } from '@/content-runtime/library-types';
import type { LibraryId, ProfileId } from '@/engines/core';
import { loadProgressSources, type LoadedProgress } from '@/lib/progress-sources';
import type { ArtifactsPageData } from '../types';

export type RecordNeed =
  'progress' | 'quizzes' | 'simulator' | 'journal' | 'playbooks' | 'reviews' | 'conceptNotes' | 'cards' | 'lessons';

export interface RecordsData {
  progress: LoadedProgress | null;
  quizzes: QuizAttemptRecord[];
  simSessions: SimSessionRecord[];
  journal: JournalEntryRecord[];
  playbooks: PlaybookRecord[];
  versions: Map<string, PlaybookVersionRecord[]>;
  reviews: NoteRecord[];
  conceptNotes: NoteRecord[];
  cardStates: CardStateRecord[];
  lessons: LessonProgressRecord[];
}

export const EMPTY_RECORDS: RecordsData = {
  progress: null,
  quizzes: [],
  simSessions: [],
  journal: [],
  playbooks: [],
  versions: new Map(),
  reviews: [],
  conceptNotes: [],
  cardStates: [],
  lessons: [],
};

const FAR_FUTURE = 8_640_000_000_000;

/** The guides of the given libraries, by concept id. */
export async function loadGuides(
  data: ArtifactsPageData,
  libraries: readonly LibraryId[],
): Promise<Map<string, GuideConcept>> {
  const urls = data.guides;
  if (!urls) throw new Error('The guide content has not been compiled yet. Run `npm run content` and reload.');
  const chunks = await Promise.all([...new Set(libraries)].map((library) => loadGuideLibrary(urls[library])));
  return new Map(chunks.flatMap((chunk) => chunk.concepts.map((concept) => [concept.id, concept] as const)));
}

/** The questions and cards of the given libraries, by concept id. */
export async function loadPractice(
  data: ArtifactsPageData,
  libraries: readonly LibraryId[],
): Promise<Map<string, PracticeConceptChunk>> {
  const urls = data.practice;
  if (!urls) throw new Error('The practice content has not been compiled yet. Run `npm run content` and reload.');
  const chunks = await Promise.all([...new Set(libraries)].map((library) => loadPracticeLibrary(urls[library])));
  return new Map(chunks.flatMap((chunk) => chunk.concepts.map((concept) => [concept.id, concept] as const)));
}

/** The learner's records a template reads; empty when there is no profile. */
export async function loadRecords(profileId: ProfileId | null, needs: ReadonlySet<RecordNeed>): Promise<RecordsData> {
  if (!profileId || needs.size === 0) return EMPTY_RECORDS;
  const repos = getRepositories();
  const [progress, quizzes, simSessions, journal, playbooks, reviews, conceptNotes, cardStates] = await Promise.all([
    needs.has('progress') ? loadProgressSources(profileId) : Promise.resolve(null),
    needs.has('quizzes') ? repos.quizzes.all(profileId) : Promise.resolve([]),
    needs.has('simulator') ? repos.simulator.all(profileId) : Promise.resolve([]),
    needs.has('journal') ? repos.journal.listAll(profileId) : Promise.resolve([]),
    needs.has('playbooks') ? repos.playbooks.listAll(profileId) : Promise.resolve([]),
    needs.has('reviews') ? repos.notes.ofType(profileId, 'journal-review') : Promise.resolve([]),
    needs.has('conceptNotes') ? repos.notes.ofType(profileId, 'concept') : Promise.resolve([]),
    needs.has('cards') ? repos.cards.due(profileId, FAR_FUTURE, null, 100_000) : Promise.resolve([]),
  ]);
  const versions = new Map<string, PlaybookVersionRecord[]>();
  if (needs.has('playbooks'))
    await Promise.all(
      playbooks.map(async (playbook) => {
        versions.set(playbook.id, await repos.playbooks.versions(playbook.id));
      }),
    );
  let lessons: LessonProgressRecord[] = [];
  if (needs.has('lessons')) {
    const rows = await Promise.all(navTracks().map((track) => repos.lessonProgress.byTrack(profileId, track.id)));
    lessons = rows.flat();
  }
  return {
    progress,
    quizzes: quizzes.filter((attempt) => attempt.status === 'finished'),
    simSessions: simSessions.filter((session) => session.deletedAt === null),
    journal: journal.filter((entry) => entry.deletedAt === null),
    playbooks: playbooks.filter((playbook) => playbook.deletedAt === null),
    versions,
    reviews: reviews.filter((note) => note.deletedAt === null),
    conceptNotes: conceptNotes.filter((note) => note.deletedAt === null),
    cardStates,
    lessons,
  };
}
