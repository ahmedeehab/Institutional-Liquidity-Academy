import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from '../ui/button';
import { Icon } from './icon';
import type { EmptyStateProps } from './types';

/**
 * A calm placeholder for empty lists and not-yet-available sections, with one clear next step. When the state stands
 * for the whole page (nothing chosen, or a record that is not there), `page` makes its title the page's heading.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  children,
  className,
  page = false,
}: Omit<EmptyStateProps, 'action'> & {
  action?: EmptyStateProps['action'];
  children?: ReactNode;
  className?: string;
  page?: boolean;
}) {
  const Heading = page ? 'h1' : 'h2';
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center',
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon name={icon} className="size-6" />
      </span>
      <div className="max-w-md space-y-1">
        <Heading className="text-base font-semibold">{title}</Heading>
        <p className="text-sm text-pretty text-muted-foreground">{description}</p>
      </div>
      {children}
      {action && (
        <Button asChild variant="outline" size="sm" className="mt-1">
          <Link href={action.href as Route}>{action.label}</Link>
        </Button>
      )}
    </div>
  );
}
