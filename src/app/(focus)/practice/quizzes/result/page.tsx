import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { FocusShell } from '@/components/layout/focus-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { QuizResult } from '@/features/practice/components/quiz-result';
import { practicePageData } from '@/features/practice/server';

export const metadata = pageMetadata('quizResult');

export default function QuizResultPage() {
  return (
    <FocusShell title="Quiz result" progress={null} exitHref={href('quizzes')} exitLabel="Exit to quizzes">
      <Suspense fallback={<PageSkeleton />}>
        <QuizResult data={practicePageData()} />
      </Suspense>
    </FocusShell>
  );
}
