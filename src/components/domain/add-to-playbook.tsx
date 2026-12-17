'use client';

/**
 * "Add to a playbook" (Blueprint §5 contextual jumps): puts an example chart or a journal trade into one of the
 * profile's playbooks, as an unsaved change of its draft that the builder shows.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { BookmarkPlus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { href } from '@/config/route-utils';
import type { PlaybookRecord } from '@/db/records';
import type { PlaybookExampleRef } from '@/engines/playbook/types';
import { addPlaybookExample, playbooksForExamples } from '@/lib/playbook-examples';
import { useProfileStore } from '@/stores/profile-store';

export function AddToPlaybook({
  example,
  variant = 'outline',
  label = 'Add to a playbook',
}: {
  /** The example to add, made when a playbook is chosen. */
  example: () => PlaybookExampleRef;
  variant?: 'outline' | 'ghost';
  label?: string;
}) {
  const router = useRouter();
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const [playbooks, setPlaybooks] = useState<PlaybookRecord[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (!profileId) return null;

  const add = async (playbook: PlaybookRecord) => {
    setBusy(true);
    try {
      const added = await addPlaybookExample(playbook.id, example());
      if (added)
        toast.success(`Added to ${playbook.name}`, {
          description: 'It is in the draft: save a version to keep it.',
          action: {
            label: 'Open',
            onClick: () => router.push(href('playbookEdit', undefined, { id: playbook.id })),
          },
        });
      else toast.info(`${playbook.name} already has this example`);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'The example was not added.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open)
          void playbooksForExamples(profileId)
            .then(setPlaybooks)
            .catch(() => setPlaybooks([]));
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button type="button" variant={variant} size="sm" disabled={busy}>
          <BookmarkPlus aria-hidden className="size-4" />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Add the example to</DropdownMenuLabel>
        {playbooks === null ? (
          <DropdownMenuItem disabled>Loading…</DropdownMenuItem>
        ) : playbooks.length === 0 ? (
          <DropdownMenuItem disabled>No playbook yet</DropdownMenuItem>
        ) : (
          playbooks.map((playbook) => (
            <DropdownMenuItem key={playbook.id} onSelect={() => void add(playbook)}>
              <span className="truncate">{playbook.name}</span>
              <span className="ml-auto text-xs text-muted-foreground">
                {playbook.currentVersion > 0 ? `v${playbook.currentVersion}` : 'draft'}
              </span>
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={href('playbooks')}>
            <Plus aria-hidden />
            Your playbooks
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
