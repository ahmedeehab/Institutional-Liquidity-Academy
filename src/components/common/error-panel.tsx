'use client';

import { CircleAlert, Download, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { diagnostics } from '@/lib/diagnostics';
import { downloadBlob } from '@/lib/download';
import { Button } from '../ui/button';
import type { ErrorPanelProps } from './types';

/** Saves the local diagnostics log as a JSON file the user can attach to a support request. */
export function downloadDiagnostics(): void {
  const blob = new Blob([diagnostics.export()], { type: 'application/json' });
  downloadBlob(blob, `ila-diagnostics-${new Date().toISOString().slice(0, 19).replaceAll(':', '')}.json`);
}

export function ErrorPanel({
  title,
  message,
  onRetry,
  retryLabel = 'Try again',
  showDiagnostics = false,
  className,
}: ErrorPanelProps & { showDiagnostics?: boolean; className?: string }) {
  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center gap-4 rounded-xl border bg-card px-6 py-10 text-center', className)}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <CircleAlert className="size-6" aria-hidden />
      </span>
      <div className="max-w-md space-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-pretty text-muted-foreground">{message}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {onRetry && (
          <Button onClick={onRetry} size="sm">
            <RefreshCw aria-hidden />
            {retryLabel}
          </Button>
        )}
        {showDiagnostics && (
          <Button onClick={downloadDiagnostics} size="sm" variant="outline">
            <Download aria-hidden />
            Download diagnostics
          </Button>
        )}
      </div>
    </div>
  );
}
