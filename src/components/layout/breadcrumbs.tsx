'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { cn } from '@/lib/cn';
import type { BreadcrumbItem } from './types';

/** Breadcrumb trail; on narrow screens only the last two levels are shown. */
export function Breadcrumbs({ items, className }: { items: BreadcrumbItem[]; className?: string }) {
  if (items.length <= 1) return null;
  return (
    <nav aria-label="Breadcrumb" className={cn('min-w-0', className)}>
      <ol className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          const hiddenOnNarrow = index < items.length - 2;
          return (
            <li
              key={item.href ?? `current:${item.label}`}
              className={cn('flex min-w-0 items-center gap-1', hiddenOnNarrow && 'hidden lg:flex')}
            >
              {index > 0 && (
                <ChevronRight
                  className={cn('size-3.5 shrink-0 opacity-60', index === items.length - 2 && 'hidden lg:block')}
                  aria-hidden
                />
              )}
              {item.href && !last ? (
                <Link
                  href={item.href as Route}
                  className="truncate rounded-sm hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={last ? 'page' : undefined}
                  className={cn('truncate', last && 'font-medium text-foreground')}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
