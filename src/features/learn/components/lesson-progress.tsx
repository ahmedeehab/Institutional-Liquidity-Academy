'use client';

/**
 * Lesson progress in the curriculum pages: which lessons of a track are done (ticks on the track and module pages),
 * and the lesson page's tracker, which records the lesson as started when it opens and completed on request.
 */

import { useEffect, useState } from 'react';
import type { Route } from 'next';
import Link from 'next/link';
import { Check, Circle, CircleDot } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getRepositories } from '@/db/client';
import type { LessonProgressRecord } from '@/db/records';
import { appEvents } from '@/lib/event-bus';
import { recordLessonProgress } from '@/lib/progress-record';
import { useProfileStore } from '@/stores/profile-store';

/** The stored progress of every lesson of a track, by lesson id (empty without a profile). */
const NO_PROGRESS = new Map<string, LessonProgressRecord>();

export function useTrackProgress(trackId: string): Map<string, LessonProgressRecord> | null {
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const status = useProfileStore((state) => state.status);
  const [loaded, setLoaded] = useState<{ key: string; records: Map<string, LessonProgressRecord> } | null>(null);
  const [version, setVersion] = useState(0);
  const key = `${profileId ?? ''}:${trackId}:${version}`;

  useEffect(() => appEvents.on('lesson.progress', () => setVersion((value) => value + 1)), []);

  useEffect(() => {
    if (!profileId) return;
    let alive = true;
    void getRepositories()
      .lessonProgress.byTrack(profileId, trackId)
      .then((list) => alive && setLoaded({ key, records: new Map(list.map((record) => [record.lessonId, record])) }))
      .catch(() => alive && setLoaded({ key, records: new Map() }));
    return () => {
      alive = false;
    };
  }, [key, profileId, trackId]);

  if (!profileId) return status === 'no-profile' || status === 'error' ? NO_PROGRESS : null;
  return loaded?.key === key ? loaded.records : (loaded?.records ?? null);
}

export interface LessonLink {
  id: string;
  title: string;
  href: string;
  meta: string;
}

/** A module's lessons with a tick for each one completed. */
export function LessonList({ trackId, lessons }: { trackId: string; lessons: LessonLink[] }) {
  const progress = useTrackProgress(trackId);
  return (
    <ol className="flex flex-col divide-y rounded-lg border">
      {lessons.map((lesson, index) => {
        const status = progress?.get(lesson.id)?.status ?? 'not-started';
        return (
          <li key={lesson.id}>
            <Link href={lesson.href as Route} className="flex items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/50">
              <span aria-hidden className="text-muted-foreground">
                {status === 'completed' ? (
                  <Check className="size-4 text-emerald-600" />
                ) : status === 'in-progress' ? (
                  <CircleDot className="size-4 text-primary" />
                ) : (
                  <Circle className="size-4" />
                )}
              </span>
              <span className="numeric w-6 text-xs text-muted-foreground">{index + 1}</span>
              <span className="flex-1 font-medium">{lesson.title}</span>
              <span className="text-xs text-muted-foreground">{lesson.meta}</span>
              <span className="sr-only">
                {status === 'completed' ? 'Completed' : status === 'in-progress' ? 'Started' : 'Not started'}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/** "n of m lessons done" for a set of lessons of a track. */
export function LessonCount({ trackId, lessonIds }: { trackId: string; lessonIds: string[] }) {
  const progress = useTrackProgress(trackId);
  if (!progress) return null;
  const done = lessonIds.filter((id) => progress.get(id)?.status === 'completed').length;
  return (
    <span className="numeric text-xs text-muted-foreground">
      {done} of {lessonIds.length} done
    </span>
  );
}

/** Records the lesson as started when it opens, and completes it on request. */
export function LessonTracker({
  lessonId,
  moduleId,
  trackId,
  conceptIds,
}: {
  lessonId: string;
  moduleId: string;
  trackId: string;
  conceptIds: string[];
}) {
  const progress = useTrackProgress(trackId);
  const [saving, setSaving] = useState(false);
  const completed = progress?.get(lessonId)?.status === 'completed';

  useEffect(() => {
    void recordLessonProgress({ lessonId, moduleId, trackId, conceptIds, action: 'open' });
  }, [conceptIds, lessonId, moduleId, trackId]);

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 p-3">
      {completed ? (
        <p className="flex items-center gap-2 text-sm font-medium">
          <Check className="size-4 text-emerald-600" aria-hidden /> Lesson completed
        </p>
      ) : (
        <>
          <p className="flex-1 text-sm text-muted-foreground">Finished reading and practising? Mark the lesson done.</p>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={() => {
              setSaving(true);
              void recordLessonProgress({ lessonId, moduleId, trackId, conceptIds, action: 'complete' }).finally(() =>
                setSaving(false),
              );
            }}
          >
            Mark lesson complete
          </Button>
        </>
      )}
    </div>
  );
}
