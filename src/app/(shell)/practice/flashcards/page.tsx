import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { DeckList } from '@/features/practice/components/deck-list';
import { practicePageData } from '@/features/practice/server';

export const metadata = pageMetadata('flashcards');

export default function FlashcardsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Flashcards"
        description="Spaced repetition for every concept: recall the card, rate how well you knew it, and the scheduler brings it back just before you would forget it."
        icon="flashcards"
      />
      <DeckList data={practicePageData()} />
    </div>
  );
}
