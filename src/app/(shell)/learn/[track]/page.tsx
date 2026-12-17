import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { TRACK_LEVEL_LABELS } from '@/config/labels';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { listTracks } from '@/content-runtime/catalog';
import { LessonCount } from '@/features/learn/components/lesson-progress';
import { trackView } from '@/features/learn/server';

type Params = { track: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return listTracks().map((track) => ({ track: track.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const track = trackView((await params).track);
  return pageMetadata('track', { title: track?.title, description: track?.summary });
}

export default async function TrackPage({ params }: { params: Promise<Params> }) {
  const track = trackView((await params).track);
  if (!track) notFound();
  const lessons = track.modules.reduce((sum, module) => sum + module.lessons.length, 0);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="track"
        eyebrow={
          <Link href={href('learn')} className="hover:text-foreground">
            Track {track.order}
          </Link>
        }
        title={track.title}
        description={track.summary}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{TRACK_LEVEL_LABELS[track.level]}</Badge>
        <Badge variant="outline">
          {track.modules.length} modules · {lessons} lessons · about {track.hours} h
        </Badge>
        <LessonCount
          trackId={track.id}
          lessonIds={track.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id))}
        />
      </div>
      <ol className="flex flex-col gap-3">
        {track.modules.map((module) => (
          <li key={module.id}>
            <Link
              href={href('module', { track: track.id, module: module.id })}
              className="flex flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:border-primary/50 sm:flex-row sm:items-center"
            >
              <span className="numeric flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium">
                {module.order}
              </span>
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="font-medium">{module.title}</span>
                <span className="text-sm text-muted-foreground">{module.summary}</span>
              </span>
              <span className="flex flex-col items-start gap-1 sm:items-end">
                <span className="text-xs text-muted-foreground">
                  {module.lessons.length} lessons · {module.minutes} min
                </span>
                <LessonCount trackId={track.id} lessonIds={module.lessons.map((lesson) => lesson.id)} />
              </span>
              <ArrowRight className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
