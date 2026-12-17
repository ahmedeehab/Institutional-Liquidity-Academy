import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, ClipboardCheck } from 'lucide-react';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { manifest } from '@/content-runtime/catalog';
import { LessonCount, LessonList } from '@/features/learn/components/lesson-progress';
import { moduleViewOf, trackView } from '@/features/learn/server';

type Params = { track: string; module: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return manifest.modules.map((unit) => ({ track: unit.trackId, module: unit.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { track, module: moduleId } = await params;
  const view = moduleViewOf(track, moduleId);
  return pageMetadata('module', { title: view?.title, description: view?.summary });
}

const TYPE_LABELS = { concept: 'Concept', walkthrough: 'Walkthrough', 'case-study': 'Condition' } as const;

export default async function ModulePage({ params }: { params: Promise<Params> }) {
  const { track: trackId, module: moduleId } = await params;
  const track = trackView(trackId);
  const unit = moduleViewOf(trackId, moduleId);
  if (!track || !unit) notFound();
  const index = track.modules.findIndex((entry) => entry.id === unit.id);
  const next = track.modules[index + 1];
  const first = unit.lessons[0];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="module"
        eyebrow={
          <Link href={href('track', { track: track.id })} className="hover:text-foreground">
            {track.title} · Module {unit.order}
          </Link>
        }
        title={unit.title}
        description={unit.summary}
        actions={
          first ? (
            <Button asChild>
              <Link href={href('lesson', { track: track.id, module: unit.id, lesson: first.id })}>
                Start the module <ArrowRight aria-hidden />
              </Link>
            </Button>
          ) : null
        }
      />
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">
          {unit.lessons.length} lessons · {unit.minutes} min
        </span>
        <LessonCount trackId={track.id} lessonIds={unit.lessons.map((lesson) => lesson.id)} />
      </div>
      <LessonList
        trackId={track.id}
        lessons={unit.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          href: href('lesson', { track: track.id, module: unit.id, lesson: lesson.id }),
          meta: `${TYPE_LABELS[lesson.type as keyof typeof TYPE_LABELS] ?? 'Lesson'} · ${lesson.minutes} min`,
        }))}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <span className="flex items-center gap-2 text-sm">
          <ClipboardCheck className="size-4" aria-hidden />
          {unit.assessment === 'quiz'
            ? 'Module assessment: a quiz on every concept of the module. Pass mark 70%.'
            : unit.assessment === 'lab'
              ? 'Module assessment: Learning Lab runs in each market condition of the module.'
              : 'This module has no assessment.'}
        </span>
        <div className="flex gap-2">
          {unit.assessment !== 'none' ? (
            <Button asChild variant="outline">
              <Link href={href('moduleAssessment', { track: track.id, module: unit.id })}>Take the assessment</Link>
            </Button>
          ) : null}
          {next ? (
            <Button asChild variant="ghost">
              <Link href={href('module', { track: track.id, module: next.id })}>
                Next: {next.title} <ArrowRight aria-hidden />
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
