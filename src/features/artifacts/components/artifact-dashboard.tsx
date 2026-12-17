'use client';

/** The artifact dashboard: counts, the templates to start from, recent artifacts and exports, and the other pages. */

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Icon } from '@/components/common/icon';
import { StatTile } from '@/components/common/stat-tile';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { href } from '@/config/route-utils';
import type { RouteId } from '@/config/routes';
import type { IconName } from '@/config/icons';
import {
  ARTIFACT_TEMPLATE_IDS,
  CATEGORY_LABELS,
  TEMPLATES,
  type ArtifactTemplateId,
} from '@/engines/artifacts/catalog';
import { formatDateTime, formatShortDay } from '@/engines/artifacts/dates';
import { useArtifactProfile } from '../hooks/use-artifact-profile';
import { useArtifacts, useExports } from '../hooks/use-artifacts';
import { ArtifactCard } from './artifact-card';
import { ImportPackage } from './import-package';

const FEATURED: ArtifactTemplateId[] = [
  'liquidity-guide',
  'ict-concept-guide',
  'a-plus-setup-guide',
  'trading-checklist',
  'flashcard-pack',
  'weekly-review',
];

const PAGES: { route: RouteId; icon: IconName; title: string; text: string }[] = [
  {
    route: 'artifactLibrary',
    icon: 'library',
    title: 'Library',
    text: 'Every artifact you have generated or imported.',
  },
  {
    route: 'artifactTemplates',
    icon: 'templates',
    title: 'Templates',
    text: `All ${ARTIFACT_TEMPLATE_IDS.length} templates, by kind.`,
  },
  {
    route: 'artifactHistory',
    icon: 'history',
    title: 'History',
    text: 'Generations, revisions and exports, newest first.',
  },
  {
    route: 'artifactExports',
    icon: 'exports',
    title: 'Export manager',
    text: 'Several at once, past exports again, imports.',
  },
];

export function ArtifactDashboard() {
  const profile = useArtifactProfile();
  const artifacts = useArtifacts(profile.profileId);
  const exports = useExports(profile.profileId, 50);
  const recent = (artifacts ?? []).slice(0, 4);
  const lastExport = exports?.[0];
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Artifacts" value={artifacts ? String(artifacts.length) : '–'} caption={null} tone="neutral" />
        <StatTile
          label="Revisions"
          value={artifacts ? String(artifacts.reduce((sum, record) => sum + record.history.length, 0)) : '–'}
          caption={null}
          tone="neutral"
        />
        <StatTile
          label="Exports"
          value={exports ? String(exports.length) : '–'}
          caption={exports && exports.length >= 50 ? 'the last 50' : null}
          tone="neutral"
        />
        <StatTile
          label="Last export"
          value={lastExport ? formatShortDay(lastExport.createdAt, profile.zone) : '–'}
          caption={lastExport?.fileName ?? null}
          tone="neutral"
        />
      </div>

      <section aria-labelledby="start-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="start-title" className="text-base font-semibold">
              Start from a template
            </h2>
            <p className="text-sm text-muted-foreground">
              Guides and checklists are built from the academy’s content; reports from your own records.
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href={href('artifactTemplates')}>
              All {ARTIFACT_TEMPLATE_IDS.length} templates <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURED.map((id) => (
            <li key={id}>
              <Link
                href={href('artifactBuilder', undefined, { template: id })}
                className="flex h-full flex-col gap-1 rounded-lg border bg-card p-4 transition-colors hover:border-primary/50"
              >
                <span className="text-sm font-medium">{TEMPLATES[id].label}</span>
                <span className="text-xs text-muted-foreground">{CATEGORY_LABELS[TEMPLATES[id].category]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="recent-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-title" className="text-base font-semibold">
            Recent artifacts
          </h2>
          <div className="flex gap-2">
            <ImportPackage profile={profile} />
            <Button variant="outline" size="sm" asChild>
              <Link href={href('artifactLibrary')}>Open the library</Link>
            </Button>
          </div>
        </div>
        {artifacts === undefined ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing yet. Generate your first artifact from a template above
            {profile.profileId ? '' : ' after creating a profile'}.
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {recent.map((record) => (
              <li key={record.id}>
                <ArtifactCard record={record} zone={profile.zone} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {exports && exports.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent exports</CardTitle>
            <CardDescription>The files you made or shared most recently.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1.5 text-sm">
              {exports.slice(0, 5).map((entry) => (
                <li key={entry.id} className="flex flex-wrap justify-between gap-2">
                  <span className="truncate">{entry.fileName}</span>
                  <span className="text-xs text-muted-foreground">{formatDateTime(entry.createdAt, profile.zone)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <nav aria-label="Artifact pages" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PAGES.map((page) => (
          <Link
            key={page.route}
            href={href(page.route)}
            className="flex items-start gap-3 rounded-lg border p-4 transition-colors hover:border-primary/50"
          >
            <Icon name={page.icon} className="mt-0.5 size-5 text-primary" />
            <span>
              <span className="block text-sm font-medium">{page.title}</span>
              <span className="block text-xs text-muted-foreground">{page.text}</span>
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
