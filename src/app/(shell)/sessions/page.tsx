import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { libraryCards } from '@/content-runtime/library.server';
import { LibraryPage } from '@/features/concepts/components/library-page';

export const metadata = pageMetadata('sessions');

export default function SessionsPage() {
  const cards = libraryCards('sessions');
  return (
    <LibraryPage
      library="sessions"
      icon="sessions"
      title="Sessions, SMT and Timeframes"
      description={`The ${cards.length} concepts of time, correlation and timeframe: the Asian, London and New York sessions, the killzones, the midnight open, the Judas swing and session manipulation; SMT divergence, SMT continuation and reading correlated pairs; and how liquidity nests, stacks, aligns and conflicts across timeframes. Every concept is generated in fourteen market conditions and nine archetypes, with its clock times, its correlated market and its higher-timeframe context drawn on the chart.`}
      cards={cards}
      links={[
        { href: href('conditions'), label: 'How each session behaves in every market condition' },
        { href: href('entryModels'), label: 'The session and time entry models built on these concepts' },
      ]}
    />
  );
}
