'use client';

/**
 * The desktop detail drawer (Blueprint §21: a table plus a detail drawer on desktops): the entry read back, with its
 * actions. Loaded when an entry is first opened.
 */

import Link from 'next/link';
import { toast } from 'sonner';
import { Check, Copy, Flag, Pencil, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { AddToPlaybook } from '@/components/domain/add-to-playbook';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { href } from '@/config/route-utils';
import { dbErrorMessage, toDbError } from '@/db/errors';
import type { JournalEntryRecord } from '@/db/records';
import type { Taxonomy } from '@/engines/journal/taxonomy';
import { entryTitle } from '../lib/display';
import { deleteEntry, duplicateEntry, setReviewStatus } from '../lib/storage';
import { EntrySummary } from './entry-summary';

export function EntryDrawer({
  entry,
  profileId,
  taxonomy,
  timeZone,
  versionLabel,
  conceptTitle,
  onClose,
}: {
  entry: JournalEntryRecord;
  profileId: string;
  taxonomy: Taxonomy;
  timeZone: string;
  versionLabel: (id: string) => string;
  conceptTitle: (id: string) => string;
  onClose: () => void;
}) {
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <SheetHeader className="border-b p-4">
          <SheetTitle>{entryTitle(entry)}</SheetTitle>
          <SheetDescription className="sr-only">The entry’s details and actions.</SheetDescription>
          <EntryActions entry={entry} profileId={profileId} onDeleted={onClose} />
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">
          <EntrySummary
            entry={entry}
            taxonomy={taxonomy}
            timeZone={timeZone}
            versionLabel={versionLabel}
            conceptTitle={conceptTitle}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function EntryActions({
  entry,
  profileId,
  onDeleted,
}: {
  entry: JournalEntryRecord;
  profileId: string;
  onDeleted: () => void;
}) {
  const run = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      toast.success(done);
    } catch (cause) {
      toast.error(dbErrorMessage(toDbError(cause).code));
    }
  };
  return (
    <div className="flex flex-wrap gap-2 pt-2">
      <Button asChild size="sm">
        <Link href={href('journalEntry', undefined, { id: entry.id })}>
          <Pencil aria-hidden />
          Edit
        </Link>
      </Button>
      {entry.review.status !== 'reviewed' && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void run(() => setReviewStatus(profileId, entry, 'reviewed'), 'Marked reviewed')}
        >
          <Check aria-hidden />
          Mark reviewed
        </Button>
      )}
      {entry.review.status !== 'flagged' && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void run(() => setReviewStatus(profileId, entry, 'flagged'), 'Flagged for a closer look')}
        >
          <Flag aria-hidden />
          Flag
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => void run(() => duplicateEntry(profileId, entry), 'A planned copy was added')}
      >
        <Copy aria-hidden />
        Duplicate
      </Button>
      <AddToPlaybook
        example={() => ({
          type: 'journal-entry',
          scenario: null,
          conceptId: null,
          entryId: entry.id,
          caption: '',
          addedAt: Date.now(),
        })}
      />
      <ConfirmDialog
        title="Delete this entry?"
        description="The entry and its screenshots are removed from your journal. Backups made before keep them."
        confirmLabel="Delete entry"
        destructive
        requireTyping={null}
        onConfirm={async () => {
          await deleteEntry(entry.id);
          onDeleted();
          toast.success('Entry deleted');
        }}
        trigger={
          <Button type="button" size="sm" variant="outline">
            <Trash2 aria-hidden />
            Delete
          </Button>
        }
      />
    </div>
  );
}
