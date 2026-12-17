import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState } from '@/components/common/empty-state';
import { FocusShell } from '@/components/layout/focus-shell';
import { CONDITION_LABELS } from '@/config/labels';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { manifest } from '@/content-runtime/catalog';
import { conceptBundle } from '@/content-runtime/library.server';
import { isMarketCondition } from '@/content-runtime/nav-catalog';
import { isTextQuestion } from '@/engines/quiz/assemble';
import { ModuleAssessment } from '@/features/learn/components/module-assessment';
import { moduleViewOf } from '@/features/learn/server';
import { practicePageData } from '@/features/practice/server';

type Params = { track: string; module: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return manifest.modules.map((entry) => ({ track: entry.trackId, module: entry.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { track: trackId, module: moduleId } = await params;
  const found = moduleViewOf(trackId, moduleId);
  return pageMetadata('moduleAssessment', { title: found ? `${found.title}: assessment` : undefined });
}

/** Questions per concept in an assessment, and the most an assessment asks. */
const PER_CONCEPT = 3;
const MAX_QUESTIONS = 25;

export default async function ModuleAssessmentPage({ params }: { params: Promise<Params> }) {
  const { track: trackId, module: moduleId } = await params;
  const unit = moduleViewOf(trackId, moduleId);
  if (!unit) notFound();
  const available = unit.lessons
    .map((lesson) => conceptBundle(lesson.id))
    .reduce((sum, bundle) => sum + (bundle?.questions.filter(isTextQuestion).length ?? 0), 0);
  const count = Math.min(MAX_QUESTIONS, available, unit.lessons.length * PER_CONCEPT);
  const conditions = unit.lessons.map((lesson) => lesson.id.replace(/^condition-/, '')).filter(isMarketCondition);

  return (
    <FocusShell
      title={`${unit.title}: assessment`}
      progress={null}
      exitHref={href('module', { track: trackId, module: moduleId })}
      exitLabel={`Exit to ${unit.title}`}
    >
      <div className="flex flex-col gap-6">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Module assessment</p>
          <h2 className="text-2xl font-semibold tracking-tight">{unit.title}</h2>
        </div>
        {unit.assessment === 'quiz' ? (
          <>
            <p className="text-sm text-muted-foreground">
              {count} questions across the module&apos;s {unit.lessons.length} concepts. Pass mark 70%. Each answer is
              explained as you go; the result is saved with your progress.
            </p>
            <ModuleAssessment
              chunks={practicePageData().chunks}
              trackId={trackId}
              moduleId={moduleId}
              title={unit.title}
              count={count}
              conceptIds={unit.lessons.filter((lesson) => lesson.type === 'concept').map((lesson) => lesson.id)}
            />
          </>
        ) : unit.assessment === 'lab' ? (
          <section className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Market conditions are assessed on charts: play a five-round Learning Lab run in each condition and aim for
              70% or better.
            </p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {conditions.map((condition) => (
                <li key={condition}>
                  <Link
                    href={href('labPlay', undefined, {
                      lab: 'classify',
                      scope: 'all',
                      level: 'standard',
                      condition,
                      rounds: '5',
                    })}
                    className="flex items-center justify-between rounded-lg border bg-card px-3 py-2.5 text-sm hover:border-primary/50"
                  >
                    <span className="font-medium">{CONDITION_LABELS[condition]}</span>
                    <span className="text-muted-foreground">Read the take · 5 rounds</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <EmptyState
            icon="assessment"
            title="Nothing to assess here"
            description="This module introduces the academy; continue with the next module."
            action={{ label: 'Back to the track', href: href('track', { track: trackId }) }}
          />
        )}
      </div>
    </FocusShell>
  );
}
