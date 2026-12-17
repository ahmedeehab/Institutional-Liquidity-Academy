import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { FocusShell } from '@/components/layout/focus-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { ReviewSession } from '@/features/practice/components/review-session';
import { practicePageData } from '@/features/practice/server';

export const metadata = pageMetadata('flashcardReview');

export default function FlashcardReviewPage() {
  return (
    <FocusShell title="Flashcard review" progress={null} exitHref={href('flashcards')} exitLabel="Exit to flashcards">
      <Suspense fallback={<PageSkeleton />}>
        <ReviewSession data={practicePageData()} />
      </Suspense>
    </FocusShell>
  );
}
