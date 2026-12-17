'use client';

/** The artifact library: every saved artifact, searchable and filterable, with quick actions and package import. */

import { useDeferredValue, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Copy, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { href } from '@/config/route-utils';
import type { ArtifactRecord } from '@/db/records';
import {
  ARTIFACT_CATEGORIES,
  CATEGORY_LABELS,
  isTemplateId,
  TEMPLATES,
  type ArtifactCategory,
} from '@/engines/artifacts/catalog';
import { useArtifactProfile } from '../hooks/use-artifact-profile';
import { useArtifacts } from '../hooks/use-artifacts';
import { ArtifactCard } from './artifact-card';
import { ImportPackage } from './import-package';

type Sort = 'updated' | 'created' | 'title';

export function ArtifactLibrary() {
  const params = useSearchParams();
  const profile = useArtifactProfile();
  const artifacts = useArtifacts(profile.profileId);
  const initialTemplate = params.get('template');
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const [category, setCategory] = useState<'all' | ArtifactCategory>(() =>
    initialTemplate && isTemplateId(initialTemplate) ? TEMPLATES[initialTemplate].category : 'all',
  );
  const [favorites, setFavorites] = useState(false);
  const [sort, setSort] = useState<Sort>('updated');
  const deferred = useDeferredValue(query.trim().toLowerCase());

  if (profile.status === 'loading' || artifacts === undefined)
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!profile.profileId)
    return (
      <EmptyState
        icon="profile"
        title="Create a profile first"
        description="Artifacts are saved to a profile’s library on this device."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );

  const shown = artifacts
    .filter((record) => category === 'all' || TEMPLATES[record.templateId].category === category)
    .filter((record) => !favorites || record.favorite)
    .filter(
      (record) =>
        !deferred ||
        record.title.toLowerCase().includes(deferred) ||
        TEMPLATES[record.templateId].label.toLowerCase().includes(deferred) ||
        record.tags.some((tag) => tag.toLowerCase().includes(deferred)) ||
        record.summary.toLowerCase().includes(deferred),
    )
    .sort((a, b) =>
      sort === 'title'
        ? a.title.localeCompare(b.title)
        : sort === 'created'
          ? b.createdAt - a.createdAt
          : b.updatedAt - a.updatedAt,
    );

  async function toggleFavorite(record: ArtifactRecord) {
    const { updateArtifactMeta } = await import('../lib/storage');
    await updateArtifactMeta(record, { favorite: !record.favorite });
  }

  async function duplicate(record: ArtifactRecord) {
    const { duplicateArtifact, loadArtifact } = await import('../lib/storage');
    const loaded = await loadArtifact(record.id);
    if (!loaded) return;
    const copy = await duplicateArtifact(record, loaded.revision.document);
    toast.success(`Copied as “${copy.title}”`);
  }

  async function remove(record: ArtifactRecord) {
    const { deleteArtifact } = await import('../lib/storage');
    await deleteArtifact(record.id);
    toast.success(`Deleted “${record.title}”`);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild>
          <Link href={href('artifactTemplates')}>New artifact</Link>
        </Button>
        <ImportPackage profile={profile} />
        <span className="ml-auto text-sm text-muted-foreground" aria-live="polite">
          {shown.length} of {artifacts.length} artifacts
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_12rem_10rem] sm:items-center">
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search titles, templates, tags"
          aria-label="Search artifacts"
        />
        <Select value={category} onValueChange={(value) => setCategory(value as 'all' | ArtifactCategory)}>
          <SelectTrigger aria-label="Kind">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Every kind</SelectItem>
            {ARTIFACT_CATEGORIES.map((id) => (
              <SelectItem key={id} value={id}>
                {CATEGORY_LABELS[id]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(value) => setSort(value as Sort)}>
          <SelectTrigger aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="updated">Last updated</SelectItem>
            <SelectItem value="created">Newest</SelectItem>
            <SelectItem value="title">Title</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="favorites-only" checked={favorites} onCheckedChange={setFavorites} />
        <Label htmlFor="favorites-only" className="font-normal">
          Favourites only
        </Label>
      </div>
      {artifacts.length === 0 ? (
        <EmptyState
          icon="artifacts"
          title="No artifacts yet"
          description="Generate a guide, a checklist, a flashcard pack or a report from a template; it is saved here."
          action={{ label: 'Browse templates', href: href('artifactTemplates') }}
        />
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing matches. Clear the search or the filters.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Artifacts">
          {shown.map((record) => (
            <li key={record.id}>
              <ArtifactCard
                record={record}
                zone={profile.zone}
                onFavorite={(item) => void toggleFavorite(item)}
                actions={
                  <>
                    <Button size="sm" asChild>
                      <Link href={href('artifactView', undefined, { id: record.id })}>Open</Link>
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <Link href={href('artifactBuilder', undefined, { id: record.id })}>Edit</Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void duplicate(record)}
                      aria-label={`Duplicate ${record.title}`}
                    >
                      <Copy className="size-4" aria-hidden />
                    </Button>
                    <ConfirmDialog
                      title={`Delete “${record.title}”?`}
                      description="It leaves the library now and is erased for good after 30 days, with its revisions and export log."
                      confirmLabel="Delete"
                      destructive
                      requireTyping={null}
                      onConfirm={() => remove(record)}
                      trigger={
                        <Button size="sm" variant="ghost" aria-label={`Delete ${record.title}`}>
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      }
                    />
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
