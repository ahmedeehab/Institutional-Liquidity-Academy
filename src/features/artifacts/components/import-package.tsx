'use client';

/** Imports an artifact package (.ila-artifact.json) exported from this or another installation of the academy. */

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';
import type { ArtifactTemplateId } from '@/engines/artifacts/catalog';
import { defaultSettings } from '@/engines/artifacts/settings';
import type { ArtifactProfile } from '../hooks/use-artifact-profile';

export function ImportPackage({
  profile,
  variant = 'outline',
}: {
  profile: ArtifactProfile;
  variant?: 'outline' | 'default' | 'secondary';
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function onFile(file: File) {
    if (!profile.profileId) {
      toast.error('Create a profile first: imported artifacts go to a profile’s library.');
      return;
    }
    setBusy(true);
    try {
      const { importPackage, ArtifactImportError } = await import('../lib/storage');
      const now = Date.now();
      try {
        const record = await importPackage(
          file,
          profile.profileId,
          (templateId: ArtifactTemplateId) =>
            defaultSettings(templateId, { now, zone: profile.zone, author: profile.author, conceptIds: [] }),
          now,
        );
        toast.success(`Imported “${record.title}”`);
        router.push(href('artifactView', undefined, { id: record.id }));
      } catch (error) {
        toast.error('Could not import the file', {
          description: error instanceof ArtifactImportError || error instanceof Error ? error.message : String(error),
        });
      }
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="import-package-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void onFile(file);
        }}
      />
      <Button type="button" variant={variant} onClick={() => inputRef.current?.click()} disabled={busy}>
        <Upload className="size-4" aria-hidden />
        {busy ? 'Importing…' : 'Import package'}
      </Button>
    </>
  );
}
