'use client';

import { useEffect, useState } from 'react';
import type { SimPlaybookRef } from '@/engines/execution/events';
import type { PlaybookDefinition } from '@/engines/playbook/types';
import type * as PlaybookModule from '../lib/playbook';

type PlaybookTools = typeof PlaybookModule;

export type SessionPlaybook =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; definition: PlaybookDefinition; tools: PlaybookTools };

/**
 * The version a session trades by, with the code that reads the market for its rules: both load only for a session
 * that has a playbook, so the workspace of one without carries none of it.
 */
export function useSessionPlaybook(ref: SimPlaybookRef | null | undefined): SessionPlaybook {
  const versionId = ref?.versionId ?? null;
  const [loaded, setLoaded] = useState<{ versionId: string; value: SessionPlaybook } | null>(null);
  useEffect(() => {
    if (!versionId) return;
    let cancelled = false;
    void import('../lib/playbook')
      .then(async (tools) => {
        const definition = await tools.sessionPlaybook(versionId);
        return definition ? ({ status: 'ready', definition, tools } as const) : ({ status: 'missing' } as const);
      })
      .catch(() => ({ status: 'missing' }) as const)
      .then((value) => {
        if (!cancelled) setLoaded({ versionId, value });
      });
    return () => {
      cancelled = true;
    };
  }, [versionId]);
  if (!versionId) return { status: 'none' };
  return loaded?.versionId === versionId ? loaded.value : { status: 'loading' };
}
