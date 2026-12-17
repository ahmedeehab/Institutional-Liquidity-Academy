import Link from 'next/link';
import { CONCEPT_TAB_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { CONCEPT_TABS, type ConceptTab } from '@/config/routes';
import { cn } from '@/lib/cn';

/** Overview plus the seven concept views (Blueprint §3), as links so every tab has its own URL. */
export function ConceptTabs({ conceptId, active }: { conceptId: string; active: ConceptTab | null }) {
  const tabs = [
    { key: 'overview', label: 'Overview', href: href('concept', { concept: conceptId }), active: active === null },
    ...CONCEPT_TABS.map((tab) => ({
      key: tab,
      label: CONCEPT_TAB_LABELS[tab],
      href: href('conceptTab', { concept: conceptId, tab }),
      active: active === tab,
    })),
  ];
  return (
    <nav aria-label="Concept sections" className="-mx-4 overflow-x-auto px-4 scrollbar-thin md:mx-0 md:px-0">
      <ul className="flex w-max gap-1 rounded-lg bg-muted p-1">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={tab.href}
              aria-current={tab.active ? 'page' : undefined}
              className={cn(
                'inline-flex h-8 items-center rounded-md px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground',
                tab.active && 'bg-background font-medium text-foreground shadow-sm',
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
