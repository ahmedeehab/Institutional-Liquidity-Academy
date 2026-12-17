import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ContentBlocks } from '@/components/content/content-blocks';
import { FocusShell } from '@/components/layout/focus-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TIER_LABELS } from '@/config/labels';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { getLesson, getModule, lessonNeighbours, listLessons, manifest } from '@/content-runtime/catalog';
import { conceptCards, conditionDefinition, indexMarkdown } from '@/content-runtime/library.server';
import { isMarketCondition } from '@/content-runtime/nav-catalog';
import { ConceptExample } from '@/features/concepts/components/concept-example';
import { SectionCard } from '@/features/concepts/components/concept-sections';
import { SmartMoneyNarrative } from '@/features/concepts/components/study-guide';
import { conceptPageData } from '@/features/concepts/server';
import { conditionShowcase } from '@/features/concepts/showcase.server';
import { studyGuide } from '@/features/concepts/study.server';
import { LessonCheckpoint } from '@/features/learn/components/lesson-checkpoint';
import { LessonTracker } from '@/features/learn/components/lesson-progress';
import { AcademyWalkthrough } from '@/features/learn/components/walkthrough';

type Params = { track: string; module: string; lesson: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return manifest.lessons.map((lesson) => ({ track: lesson.trackId, module: lesson.moduleId, lesson: lesson.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { track: trackId, module: moduleId, lesson: lessonId } = await params;
  return pageMetadata('lesson', { title: getLesson(trackId, moduleId, lessonId)?.title });
}

function ConceptLesson({
  conceptId,
  lesson,
}: {
  conceptId: string;
  lesson: { id: string; moduleId: string; trackId: string };
}) {
  const data = conceptPageData(conceptId);
  if (!data) return null;
  const { bundle } = data;
  const { md, concept } = bundle;
  const guide = studyGuide(bundle);
  const questionMd = Object.fromEntries(Object.entries(md).filter(([key]) => key.startsWith('question.')));
  return (
    <div className="flex flex-col gap-5">
      <p className="text-base leading-relaxed text-muted-foreground">{concept.summary}</p>
      <SectionCard title="Definition">
        <ContentBlocks nodes={md.definition} />
      </SectionCard>
      <SectionCard title="Institutional objective">
        <ContentBlocks nodes={md.institutionalIntent} />
      </SectionCard>
      <SmartMoneyNarrative guide={guide} />
      <section aria-labelledby="lesson-example" className="flex flex-col gap-2">
        <h2 id="lesson-example" className="text-base font-semibold">
          See it on a chart
        </h2>
        <ConceptExample data={data} compact />
      </section>
      <SectionCard title="How it forms">
        <ContentBlocks nodes={md['mechanics.formation']} />
      </SectionCard>
      <div className="grid gap-5 sm:grid-cols-2">
        <SectionCard title="Confirmation">
          <ContentBlocks nodes={md['mechanics.confirmation']} />
        </SectionCard>
        <SectionCard title="Invalidation">
          <ContentBlocks nodes={md['mechanics.invalidation']} />
        </SectionCard>
        <SectionCard title="Entry">
          <ContentBlocks nodes={md['mechanics.entry']} />
        </SectionCard>
        <SectionCard title="Stop">
          <ContentBlocks nodes={md['mechanics.stop']} />
        </SectionCard>
        <SectionCard title="Targets">
          <ContentBlocks nodes={md['mechanics.targets']} />
        </SectionCard>
        <SectionCard title="Management">
          <ContentBlocks nodes={md['mechanics.management']} />
        </SectionCard>
      </div>
      {md.keyPoints ? (
        <SectionCard title="Key points">
          <ContentBlocks nodes={md.keyPoints} />
        </SectionCard>
      ) : null}
      {md.misconceptions ? (
        <SectionCard title="Common misconceptions">
          <ContentBlocks nodes={md.misconceptions} />
        </SectionCard>
      ) : null}
      <LessonCheckpoint
        lessonId={lesson.id}
        moduleId={lesson.moduleId}
        trackId={lesson.trackId}
        conceptId={concept.id}
        conceptTitle={concept.title}
        questions={bundle.questions}
        md={questionMd}
      />
      <p className="text-sm">
        <Link href={href('concept', { concept: concept.id })} className="font-medium text-primary hover:underline">
          Open the full concept page
        </Link>{' '}
        <span className="text-muted-foreground">
          for all 126 examples, the condition matrix, timeframes, comparisons and the risk example.
        </span>
      </p>
    </div>
  );
}

/** The orientation lesson opens a generated market of its own, so the first lesson already has a chart to explore. */
function WalkthroughExample() {
  const data = conceptPageData('liquidity-sweeps');
  if (!data) return null;
  return (
    <section aria-labelledby="lesson-example" className="flex flex-col gap-2">
      <h2 id="lesson-example" className="text-base font-semibold">
        See it on a chart: a generated market
      </h2>
      <p className="text-sm text-muted-foreground">
        Liquidity sweeps in a complex market. Switch the archetype, step through the narrative, and note the QA check
        each market passes.
      </p>
      <ConceptExample data={data} compact initialArchetype="complex" />
    </section>
  );
}

function ConditionLesson({ condition }: { condition: string }) {
  if (!isMarketCondition(condition)) return null;
  const definition = conditionDefinition(condition);
  if (!definition) return null;
  const best = conceptCards()
    .filter((card) => card.conditionTiers[condition] === 'high')
    .slice(0, 10);
  const showcase = conditionShowcase(condition);
  return (
    <div className="flex flex-col gap-5">
      <p className="text-base leading-relaxed text-muted-foreground">{definition.summary}</p>
      <SectionCard title="What it looks like">
        <ContentBlocks nodes={indexMarkdown(`condition.${condition}.description`)} />
      </SectionCard>
      {showcase && (
        <section aria-labelledby="lesson-example" className="flex flex-col gap-2">
          <h2 id="lesson-example" className="text-base font-semibold">
            See it on a chart: {showcase.data.bundle.concept.title} in this condition
          </h2>
          <ConceptExample data={showcase.data} compact initialArchetype={showcase.archetype} slots={showcase.slots} />
        </section>
      )}
      <SectionCard title="How to trade it">
        <ContentBlocks nodes={indexMarkdown(`condition.${condition}.teachingNotes`)} />
      </SectionCard>
      <SectionCard title="Concepts most reliable here">
        <ul className="flex flex-wrap gap-2">
          {best.map((card) => (
            <li key={card.id}>
              <Link href={href('concept', { concept: card.id })}>
                <Badge variant="outline" className="font-normal hover:border-primary/50">
                  {card.title} · {TIER_LABELS.high}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      </SectionCard>
      <p className="text-sm">
        <Link href={href('condition', { condition })} className="font-medium text-primary hover:underline">
          Open the condition page
        </Link>{' '}
        <span className="text-muted-foreground">for every concept rated in this condition.</span>
      </p>
    </div>
  );
}

export default async function LessonPage({ params }: { params: Promise<Params> }) {
  const { track: trackId, module: moduleId, lesson: lessonId } = await params;
  const lesson = getLesson(trackId, moduleId, lessonId);
  const entry = getModule(trackId, moduleId);
  if (!lesson || !entry) notFound();
  const { previous, next } = lessonNeighbours(trackId, moduleId, lessonId);
  const lessons = listLessons(trackId, moduleId);
  const conceptIds = lesson.type === 'concept' ? [lesson.id] : [];

  return (
    <FocusShell
      title={lesson.title}
      progress={lessons.length > 0 ? lesson.order / lessons.length : null}
      exitHref={href('module', { track: trackId, module: moduleId })}
      exitLabel={`Exit to ${entry.title}`}
    >
      <div className="flex flex-col gap-6">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            {entry.title} · Lesson {lesson.order} of {lessons.length} · {lesson.estimatedMinutes} min
          </p>
          <h2 className="text-2xl font-semibold tracking-tight">{lesson.title}</h2>
        </div>
        {lesson.type === 'concept' ? (
          <ConceptLesson conceptId={lesson.id} lesson={lesson} />
        ) : lesson.type === 'case-study' ? (
          <ConditionLesson condition={lesson.id.replace(/^condition-/, '')} />
        ) : (
          <>
            <AcademyWalkthrough />
            <WalkthroughExample />
          </>
        )}
        <LessonTracker lessonId={lesson.id} moduleId={moduleId} trackId={trackId} conceptIds={conceptIds} />
        <nav aria-label="Lesson navigation" className="flex items-center justify-between gap-2">
          {previous ? (
            <Button asChild variant="outline">
              <Link href={href('lesson', { track: trackId, module: moduleId, lesson: previous.id })}>
                <ArrowLeft aria-hidden />
                {previous.title}
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <Button asChild>
            <Link
              href={
                next
                  ? href('lesson', { track: trackId, module: moduleId, lesson: next.id })
                  : href('moduleAssessment', { track: trackId, module: moduleId })
              }
            >
              {next ? next.title : 'Module assessment'}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </nav>
      </div>
    </FocusShell>
  );
}
