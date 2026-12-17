'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';
import type { BadgeSource } from '@/config/types';
import { cn } from '@/lib/cn';

/** Accessible text for each badge source. */
export const BADGE_LABELS: Record<BadgeSource, (count: number) => string> = {
  'streak-days': (n) => `${n}-day streak`,
  'cards-due': (n) => `${n} cards due`,
  'open-sim-session': () => 'A simulator session is open',
  'entries-to-review': (n) => `${n} entries to review`,
  'backup-due': () => 'Backup due',
};

/** Count shown on a navigation item; a dot when only presence matters. */
export function NavBadge({
  count,
  dot = false,
  label,
  className,
}: {
  count: number;
  dot?: boolean;
  label: string;
  className?: string;
}) {
  if (count <= 0) return null;
  if (dot) {
    return (
      <span className={cn('size-2 rounded-full bg-primary', className)} role="status">
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        'numeric inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[0.6875rem] font-semibold text-primary-foreground',
        className,
      )}
      aria-label={label}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

/** A navigation link that marks the current page for assistive technology. */
export function NavLink({ active, className, ...props }: ComponentProps<typeof Link> & { active: boolean }) {
  return (
    <Link
      aria-current={active ? 'page' : undefined}
      data-active={active || undefined}
      className={className}
      {...props}
    />
  );
}
