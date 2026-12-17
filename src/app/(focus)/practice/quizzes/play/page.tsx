import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { FocusShell } from '@/components/layout/focus-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { QuizPlay } from '@/features/practice/components/quiz-play';
import { practicePageData } from '@/features/practice/server';

export const metadata = pageMetadata('quizPlay');

export default function QuizPlayPage() {
  return (
    <FocusShell title="Quiz" progress={null} exitHref={href('quizzes')} exitLabel="Exit to quizzes">
      <Suspense fallback={<PageSkeleton />}>
        <QuizPlay data={practicePageData()} />
      </Suspense>
    </FocusShell>
  );
}
