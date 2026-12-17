import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { libraryCards, libraryLookalikeCount } from '@/content-runtime/library.server';
import { LibraryPage } from '@/features/concepts/components/library-page';

export const metadata = pageMetadata('inducement');

export default function InducementLibraryPage() {
  const cards = libraryCards('inducement');
  const lookalikes = libraryLookalikeCount('inducement');
  return (
    <LibraryPage
      library="inducement"
      icon="inducement"
      title="Inducement Library"
      description={`The ${cards.length} inducement concepts: the structure that defines inducement, the pools that carry it, the points of interest it guards and the traders it traps. Each one shows where the bait sits, who takes it and what the real level is, classified like the framework concepts, with fourteen market conditions, generated examples for nine archetypes, a multi-timeframe view, lookalike comparisons and practice.`}
      cards={cards}
      links={[
        { href: href('compare'), label: `${lookalikes} inducement lookalike comparisons` },
        {
          href: href('concept', { concept: 'engineered-inducement' }),
          label: 'Engineered inducement, the framework concept',
        },
      ]}
    />
  );
}
