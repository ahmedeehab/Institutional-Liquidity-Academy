import Link from 'next/link';
import { Construction } from 'lucide-react';
import { Icon } from '@/components/common/icon';
import { PageHeader } from '@/components/common/page-header';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TRACK_LEVEL_LABELS } from '@/config/labels';
import { PRIMARY_NAV } from '@/config/navigation';
import { pageMetadata } from '@/config/page-metadata';
import { ROUTE_META } from '@/config/route-meta';
import { href, isStaticRoute, staticHref, type StaticRouteId } from '@/config/route-utils';
import { LIBRARY_INDEX_ROUTES, type RouteId } from '@/config/routes';
import { listTracks } from '@/content-runtime/catalog';
import { libraryCards, libraryIndex } from '@/content-runtime/library.server';
import { COMPARISON_PAIRS, LIBRARY_IDS, MARKET_CONDITIONS } from '@/engines/core';
import { LAB_IDS } from '@/engines/lab/types';
import { pluralize } from '@/lib/strings';

export const metadata = pageMetadata('learn');

/**
 * The Learn hub. On phones and tablets the sidebar is hidden, so this page is how the libraries are reached: it
 * lists every library (from LIBRARY_IDS), the other pages under Learn in the navigation tree, and the tracks.
 */
export default function LearnPage() {
  const library = libraryIndex();
  const libraryRoutes = new Set<RouteId>(Object.values(LIBRARY_INDEX_ROUTES));
  const libraries = LIBRARY_IDS.map((id) => {
    const route = LIBRARY_INDEX_ROUTES[id];
    const cards = libraryCards(id);
    const families = new Set(cards.map((card) => card.family)).size;
    // Tools that live under a library, such as the pre-trade checklist under the A+ models.
    const tools = (Object.keys(ROUTE_META) as RouteId[]).filter(
      (candidate): candidate is StaticRouteId => ROUTE_META[candidate].parent === route && isStaticRoute(candidate),
    );
    return {
      route,
      facts: `${pluralize(cards.length, 'concept')} in ${pluralize(families, 'family', 'families')}`,
      tools,
    };
  });
  const facts: Partial<Record<RouteId, string>> = {
    lab: `${pluralize(LAB_IDS.length, 'lab')} on ${pluralize(
      library.concepts.filter((card) => card.labs.length > 0).length,
      'concept',
    )}`,
    compare: `${pluralize(COMPARISON_PAIRS.length, 'class comparison')} and ${pluralize(library.lookalikes.length, 'lookalike')}`,
    conditions: pluralize(MARKET_CONDITIONS.length, 'market condition'),
    glossary: pluralize(library.glossary.length, 'term'),
  };
  const learn = PRIMARY_NAV.find((item) => item.id === 'learn');
  const reference = (learn?.children ?? [])
    .map((child) => child.route)
    .filter((route): route is StaticRouteId => route !== 'learn' && !libraryRoutes.has(route) && isStaticRoute(route));
  const tracks = listTracks();

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        icon="learn"
        title="Learn"
        description="Five libraries of concepts and trade models, a lab to practise them on generated markets, the comparisons and the glossary that tie them together, and the curriculum's ten tracks."
      />

      <section aria-labelledby="learn-libraries" className="flex flex-col gap-3">
        <h2 id="learn-libraries" className="text-base font-semibold">
          Libraries
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {libraries.map(({ route, facts: line, tools }) => (
            <li key={route}>
              <Card className="relative h-full gap-3 py-4 transition-colors hover:border-primary/50">
                <CardHeader className="gap-2 px-4">
                  <CardTitle className="text-sm">
                    <Link
                      href={staticHref(route)}
                      className="flex items-center gap-2 after:absolute after:inset-0 focus-visible:outline-none"
                    >
                      <Icon name={ROUTE_META[route].icon} className="size-4 text-primary" />
                      {ROUTE_META[route].title}
                    </Link>
                  </CardTitle>
                  <CardDescription className="line-clamp-3">{ROUTE_META[route].description}</CardDescription>
                  <p className="numeric text-xs text-muted-foreground">{line}</p>
                </CardHeader>
                {tools.length > 0 && (
                  <div className="relative z-10 flex flex-wrap gap-2 px-4">
                    {tools.map((tool) => (
                      <Link
                        key={tool}
                        href={staticHref(tool)}
                        className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-xs font-medium hover:border-primary/50"
                      >
                        <Icon name={ROUTE_META[tool].icon} className="size-3.5" />
                        {ROUTE_META[tool].title}
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="learn-reference" className="flex flex-col gap-3">
        <h2 id="learn-reference" className="text-base font-semibold">
          Across the libraries
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {reference.map((route) => (
            <li key={route}>
              <Link
                href={staticHref(route)}
                className="flex h-full flex-col gap-1 rounded-lg border bg-card p-4 text-sm hover:border-primary/50"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Icon name={ROUTE_META[route].icon} className="size-4 text-primary" />
                  {ROUTE_META[route].title}
                </span>
                <span className="text-muted-foreground">{ROUTE_META[route].description}</span>
                {facts[route] && (
                  <span className="numeric mt-auto pt-1 text-xs text-muted-foreground">{facts[route]}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="learn-tracks" className="flex flex-col gap-3">
        <h2 id="learn-tracks" className="text-base font-semibold">
          Curriculum
        </h2>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Construction className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          The ten tracks are being written; each opens with its orientation, and lessons will draw on the libraries
          above.
        </p>
        <ol className="grid gap-2 sm:grid-cols-2">
          {tracks.map((track) => (
            <li key={track.id}>
              <Link
                href={href('track', { track: track.id })}
                className="flex h-full flex-col gap-0.5 rounded-lg border bg-card px-4 py-3 text-sm hover:border-primary/50"
              >
                <span className="font-medium">
                  <span className="numeric mr-1.5 text-muted-foreground">{track.order}.</span>
                  {track.title}
                </span>
                <span className="line-clamp-2 text-xs text-muted-foreground">
                  {TRACK_LEVEL_LABELS[track.level]} · {track.summary}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
