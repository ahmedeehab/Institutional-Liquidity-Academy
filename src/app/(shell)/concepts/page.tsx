import { pageMetadata } from '@/config/page-metadata';
import { libraryCards } from '@/content-runtime/library.server';
import { LibraryPage } from '@/features/concepts/components/library-page';

export const metadata = pageMetadata('concepts');

export default function ConceptLibraryPage() {
  const cards = libraryCards('liquidity');
  return (
    <LibraryPage
      library="liquidity"
      icon="library"
      title="Liquidity Library"
      description={`The ${cards.length} concepts of the Engineered Liquidity Framework. Each one has its mechanics, classification, behaviour in fourteen market conditions, generated examples for nine archetypes, a multi-timeframe view, comparisons and practice.`}
      cards={cards}
    />
  );
}
