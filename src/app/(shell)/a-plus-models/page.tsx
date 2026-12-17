import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { libraryCards, libraryLookalikeCount } from '@/content-runtime/library.server';
import { LibraryPage } from '@/features/concepts/components/library-page';

export const metadata = pageMetadata('aPlusModels');

export default function APlusModelsPage() {
  const cards = libraryCards('a-plus-models');
  const lookalikes = libraryLookalikeCount('a-plus-models');
  return (
    <LibraryPage
      library="a-plus-models"
      icon="a-plus-models"
      title="A+ Trade Models"
      description={`The ${cards.length} A+ trade models: higher-timeframe reversals, trend continuations, killzone and time models, and confluence stacks. Each one is an entry model with every gate of the house A+ rubric in place: the daily bias, the draw, the killzone, meaningful liquidity, the shift, the location and the reward. Every generated example is graded factor by factor, in fourteen market conditions and nine archetypes, so you can see exactly what drops a setup from A+ to A, B or no trade.`}
      cards={cards}
      links={[
        { href: href('aPlusChecklist'), label: 'Pre-trade checklist: grade your own setup' },
        { href: href('compare'), label: `${lookalikes} comparisons with the entry models they upgrade` },
      ]}
    />
  );
}
