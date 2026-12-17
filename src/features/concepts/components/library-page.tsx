/**
 * A library index page: header with question and card totals, the filterable concept list, the page's own onward
 * links, and links to every other library (derived from the library list, so a new library appears everywhere).
 * Server component; the list itself is the client ConceptLibrary.
 */

import type { Route } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Icon } from '@/components/common/icon';
import { PageHeader } from '@/components/common/page-header';
import type { IconName } from '@/config/icons';
import { ROUTE_META } from '@/config/route-meta';
import { href } from '@/config/route-utils';
import { LIBRARY_INDEX_ROUTES } from '@/config/routes';
import type { ConceptCard } from '@/content-runtime/library-types';
import { LIBRARY_IDS, type LibraryId } from '@/engines/core';
import { ConceptLibrary, LibraryTotals } from './concept-library';

export function LibraryPage({
  library,
  icon,
  title,
  description,
  cards,
  links = [],
}: {
  library: LibraryId;
  icon: IconName;
  title: string;
  description: string;
  cards: ConceptCard[];
  /** This library's own onward links (its comparisons, a related concept, a tool). */
  links?: { href: Route; label: string }[];
}) {
  const others = LIBRARY_IDS.filter((id) => id !== library).map((id) => LIBRARY_INDEX_ROUTES[id]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={icon} title={title} description={description} actions={<LibraryTotals cards={cards} />} />
      <ConceptLibrary cards={cards} />
      {links.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex items-center justify-between rounded-lg border bg-card px-4 py-3 text-sm font-medium hover:border-primary/50"
            >
              {link.label} <ArrowRight className="ml-3 size-4" aria-hidden />
            </Link>
          ))}
        </div>
      )}
      <nav aria-label="Other libraries" className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">Other libraries</h2>
        <ul className="flex flex-wrap gap-2">
          {others.map((route) => (
            <li key={route}>
              <Link
                href={href(route)}
                className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-sm hover:border-primary/50"
              >
                <Icon name={ROUTE_META[route].icon} className="size-4 text-muted-foreground" />
                {ROUTE_META[route].title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
