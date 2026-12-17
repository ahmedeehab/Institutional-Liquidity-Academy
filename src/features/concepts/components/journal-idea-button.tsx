'use client';

/** "Journal this as an idea": one tap saves the example on screen as a planned journal entry with a snapshot. */

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { BookPlus, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';
import { dbErrorMessage, toDbError } from '@/db/errors';
import type { TimeframeId } from '@/engines/core';
import type { ScenarioBundle } from '@/engines/scenario/bundle';
import { useProfileStore } from '@/stores/profile-store';

export function JournalIdeaButton({
  bundle,
  conceptId,
  conceptTitle,
  objective,
  timeframe,
  mainTakeId,
}: {
  bundle: ScenarioBundle;
  conceptId: string;
  conceptTitle: string;
  objective: string | null;
  timeframe: TimeframeId;
  mainTakeId: string | null;
}) {
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const timeZone = useProfileStore((state) => state.profile?.preferences.displayTimeZone ?? 'UTC');
  const currency = useProfileStore((state) => state.profile?.preferences.risk.accountCurrency ?? 'USD');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ key: string; id: string } | null>(null);
  const key = bundle.meta.key;
  if (!profileId) return null;
  if (saved?.key === key)
    return (
      <Button asChild variant="ghost" size="sm">
        <Link href={href('journalEntry', undefined, { id: saved.id })}>
          <Check className="size-4" aria-hidden /> In your journal
        </Link>
      </Button>
    );
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={saving}
      title="Save this example as an idea in your journal, with a snapshot of the chart"
      onClick={async () => {
        setSaving(true);
        try {
          const { journalIdea } = await import('../lib/journal-idea');
          const id = await journalIdea({
            profileId,
            bundle,
            conceptId,
            conceptTitle,
            objective,
            timeframe,
            mainTakeId,
            examplePath: `${window.location.pathname}${window.location.search}`,
            currency,
            timeZone,
          });
          setSaved({ key, id });
          toast.success('The example was added to your journal as an idea');
        } catch (cause) {
          toast.error(dbErrorMessage(toDbError(cause).code));
        } finally {
          setSaving(false);
        }
      }}
    >
      <BookPlus className="size-4" aria-hidden /> {saving ? 'Saving…' : 'Journal as an idea'}
    </Button>
  );
}
