'use client';

import { useEffect } from 'react';
import { ErrorPanel } from '@/components/common/error-panel';
import { logger } from '@/lib/diagnostics';

const log = logger('route');

/** Route error boundary (Blueprint §1.7): logs locally and offers a retry without losing the shell. */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    log.error('route render failed', { message: error.message, digest: error.digest ?? null });
  }, [error]);

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <ErrorPanel
        title="This page hit a problem"
        message="Your data is safe. Try again, and if it keeps happening, download the diagnostics log."
        onRetry={reset}
        showDiagnostics
      />
    </div>
  );
}
