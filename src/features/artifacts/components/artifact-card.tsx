'use client';

/** One artifact in the library and on the dashboard: title, template, revision, size and quick actions. */

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { Icon } from '@/components/common/icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { href } from '@/config/route-utils';
import type { ArtifactRecord } from '@/db/records';
import { CATEGORY_LABELS, TEMPLATES } from '@/engines/artifacts/catalog';
import { formatShortDay } from '@/engines/artifacts/dates';
import { cn } from '@/lib/cn';

export function ArtifactCard({
  record,
  zone,
  onFavorite,
  actions,
}: {
  record: ArtifactRecord;
  zone: string;
  onFavorite?: (record: ArtifactRecord) => void;
  actions?: ReactNode;
}) {
  const template = TEMPLATES[record.templateId];
  return (
    <Card className="gap-2 py-4" data-testid="artifact-card">
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-md bg-primary/10 p-1.5 text-primary" aria-hidden>
            <Icon
              name={
                template.category === 'reports'
                  ? 'analytics'
                  : template.category === 'study'
                    ? 'flashcards'
                    : template.category === 'playbooks'
                      ? 'checklist'
                      : 'artifacts'
              }
              className="size-4"
            />
          </span>
          <div className="min-w-0 flex-1">
            <Link
              href={href('artifactView', undefined, { id: record.id })}
              className="line-clamp-2 font-medium hover:text-primary hover:underline"
            >
              {record.title}
            </Link>
            <p className="text-xs text-muted-foreground">
              {template.label} · {CATEGORY_LABELS[template.category]}
            </p>
          </div>
          {onFavorite ? (
            <Button
              size="icon"
              variant="ghost"
              className="size-8 shrink-0"
              onClick={() => onFavorite(record)}
              aria-label={
                record.favorite ? `Remove ${record.title} from favourites` : `Add ${record.title} to favourites`
              }
              aria-pressed={record.favorite}
            >
              <Star className={cn('size-4', record.favorite && 'fill-current text-amber-500')} aria-hidden />
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>Updated {formatShortDay(record.updatedAt, zone)}</span>
          <span aria-hidden>·</span>
          <span>Revision {record.revision}</span>
          <span aria-hidden>·</span>
          <span>{record.stats.words.toLocaleString('en-US')} words</span>
          {record.stats.pages ? (
            <>
              <span aria-hidden>·</span>
              <span>{record.stats.pages} pages</span>
            </>
          ) : null}
          {record.origin !== 'generated' ? (
            <Badge variant="muted">{record.origin === 'imported' ? 'Imported' : 'Copy'}</Badge>
          ) : null}
          {record.tags.map((tag) => (
            <Badge key={tag} variant="outline">
              {tag}
            </Badge>
          ))}
        </div>
        {actions ? <div className="flex flex-wrap gap-2 pt-1">{actions}</div> : null}
      </CardContent>
    </Card>
  );
}
