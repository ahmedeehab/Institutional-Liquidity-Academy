import type { ReactNode } from 'react';
import type { IconName } from '@/config/icons';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  icon?: IconName;
  /** Small label above the title, e.g. a family or level. */
  eyebrow?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** The heading block at the top of every page; the title is the page's only <h1>. */
export function PageHeader({ title, description, icon, eyebrow, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span className="mt-0.5 hidden size-10 shrink-0 items-center justify-center rounded-lg border bg-card text-primary sm:flex">
            <Icon name={icon} className="size-5" />
          </span>
        )}
        <div className="min-w-0 space-y-1">
          {eyebrow ? (
            <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{eyebrow}</div>
          ) : null}
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
          {description ? (
            <p className="max-w-2xl text-sm text-pretty text-muted-foreground sm:text-base">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
