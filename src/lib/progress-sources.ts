/**
 * Reads everything progress tracking is computed from, for one profile: the learning record, active time, quiz
 * attempts, lab runs, simulator sessions, journal entries and reviews, playbooks and the achievements unlocked.
 * The tracker and the progress pages share it, so they always count the same things.
 */

import { getRepositories } from '@/db/client';
import type { JournalEntryRecord, MasteryRecord } from '@/db/records';
import type { ProfileId, UtcMs } from '@/engines/core';
import type { ProgressSources } from '@/engines/progress/inputs';
import { compositeId } from '@/lib/ids';

export interface LoadedProgress {
  sources: ProgressSources & { journal: JournalEntryRecord[] };
  /** The mastery records as stored (the tracker compares them with what it computes). */
  stored: MasteryRecord[];
}

export async function loadProgressSources(profileId: ProfileId): Promise<LoadedProgress> {
  const repos = getRepositories();
  const [
    statements,
    activity,
    attempts,
    labRuns,
    simSessions,
    journal,
    reviewNotes,
    playbooks,
    scans,
    achievements,
    stored,
  ] = await Promise.all([
    repos.progress.listSince(profileId, 0),
    repos.activity.all(profileId),
    repos.quizzes.all(profileId),
    repos.labRuns.all(profileId),
    repos.simulator.all(profileId),
    repos.journal.listAll(profileId),
    repos.notes.ofType(profileId, 'journal-review'),
    repos.playbooks.listAll(profileId),
    repos.settings.countPrefix(compositeId(profileId, 'playbook.scan.')),
    repos.achievements.list(profileId),
    repos.mastery.all(profileId),
  ]);
  let trackingSince: UtcMs | null = null;
  for (const day of activity) if (trackingSince === null || day.firstAt < trackingSince) trackingSince = day.firstAt;
  return {
    sources: {
      statements,
      activity,
      trackingSince,
      attempts,
      labRuns,
      simSessions,
      journal,
      reviewNotes,
      playbookVersions: playbooks.reduce((sum, playbook) => sum + playbook.currentVersion, 0),
      playbookScans: scans,
      achievements,
    },
    stored,
  };
}
