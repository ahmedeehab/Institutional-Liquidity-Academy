import type { Route } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Icon } from '@/components/common/icon';
import { PageHeader } from '@/components/common/page-header';
import type { IconName } from '@/config/icons';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { DRILLS } from '@/features/practice/lib/drills';
import { practicePageData } from '@/features/practice/server';

export const metadata = pageMetadata('practice');

export default function PracticePage() {
  const data = practicePageData();
  const questions = data.libraries.reduce((sum, library) => sum + library.questions, 0);
  const cards = data.libraries.reduce((sum, library) => sum + library.cards, 0);
  const sections: { icon: IconName; title: string; description: string; link: Route; label: string }[] = [
    {
      icon: 'quiz',
      title: 'Daily quiz',
      description: 'Ten questions from every library, the same set all day.',
      link: href('quizPlay', undefined, { id: 'daily' }),
      label: 'Start today’s quiz',
    },
    {
      icon: 'quiz',
      title: 'Quizzes',
      description: `${questions.toLocaleString('en-US')} questions: build a quiz from any library, timed or untimed, and review every attempt.`,
      link: href('quizzes'),
      label: 'Open quizzes',
    },
    {
      icon: 'flashcards',
      title: 'Flashcards',
      description: `${cards.toLocaleString('en-US')} cards scheduled by FSRS, one deck per library, with a cram mode.`,
      link: href('flashcards'),
      label: 'Review cards',
    },
    {
      icon: 'drills',
      title: 'Drills',
      description: `${DRILLS.length} focused pattern-recognition drills on generated charts, with your best scores.`,
      link: href('drills'),
      label: 'Open drills',
    },
    {
      icon: 'lab',
      title: 'Learning lab',
      description: 'Map the liquidity, read the take, call the draw, plan the trade and grade the setup.',
      link: href('lab'),
      label: 'Open the lab',
    },
    {
      icon: 'simulator',
      title: 'Simulator',
      description: 'Trade generated or imported markets bar by bar, then read the debrief.',
      link: href('simulator'),
      label: 'Open the simulator',
    },
  ];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Practice"
        description="Recall, recognition and execution: quizzes and flashcards for what you know, drills and the lab for what you see, the simulator for what you do."
        icon="practice"
      />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((section) => (
          <li key={section.title}>
            <Link
              href={section.link}
              className="flex h-full flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:border-primary/50"
            >
              <span className="flex items-center gap-2 font-medium">
                <Icon name={section.icon} className="size-4" />
                {section.title}
              </span>
              <span className="flex-1 text-sm text-muted-foreground">{section.description}</span>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
                {section.label} <ArrowRight className="size-3.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
