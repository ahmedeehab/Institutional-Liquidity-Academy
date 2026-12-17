import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { libraryCards, libraryLookalikeCount } from '@/content-runtime/library.server';
import { LibraryPage } from '@/features/concepts/components/library-page';

export const metadata = pageMetadata('entryModels');

export default function EntryModelsPage() {
  const cards = libraryCards('entry-models');
  const lookalikes = libraryLookalikeCount('entry-models');
  return (
    <LibraryPage
      library="entry-models"
      icon="entry-models"
      title="Entry Models"
      description={`The ${cards.length} entry models: the core ICT models, entries at each PD array, the session and time models, and reversal and continuation models. Each one is a complete trade plan, with its window, the timeframes for bias, setup and entry, a checklist, the stop and the targets, and generated examples that show the entry, the stop and the outcome in fourteen market conditions and nine archetypes.`}
      cards={cards}
      links={[{ href: href('compare'), label: `${lookalikes} entry model lookalike comparisons` }]}
    />
  );
}
