import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { libraryCards, libraryLookalikeCount } from '@/content-runtime/library.server';
import { LibraryPage } from '@/features/concepts/components/library-page';

export const metadata = pageMetadata('priceAction');

export default function PriceActionLibraryPage() {
  const cards = libraryCards('price-action');
  const lookalikes = libraryLookalikeCount('price-action');
  return (
    <LibraryPage
      library="price-action"
      icon="price-action"
      title="Price Action Library"
      description={`The ${cards.length} price action concepts: market structure, candle behaviour, price delivery arrays and price patterns. Each one is read through the liquidity it takes and classified like the framework concepts, with mechanics, behaviour in fourteen market conditions, generated examples for nine archetypes, a multi-timeframe view, lookalike comparisons and practice.`}
      cards={cards}
      links={[{ href: href('compare'), label: `${lookalikes} price action lookalike comparisons` }]}
    />
  );
}
