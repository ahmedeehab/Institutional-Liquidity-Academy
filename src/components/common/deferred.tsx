'use client';

import { useState, type ReactNode } from 'react';
import { useIdle } from '@/lib/hooks/use-idle';

/**
 * Keeps occasional, code-split UI (the command palette, the shortcuts sheet) off the critical path:
 * the children render once the browser is idle after load, or at once when `when` becomes true,
 * and stay mounted from then on so closing animations are never cut short.
 */
export function Deferred({ when, children }: { when: boolean; children: ReactNode }) {
  const idle = useIdle();
  const [mounted, setMounted] = useState(false);
  if ((when || idle) && !mounted) setMounted(true);
  return mounted || when || idle ? children : null;
}
