'use client';

import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/lib/hooks/use-online-status';
import { cn } from '@/lib/cn';

/** A small, polite notice while the browser is offline; the app keeps working from local data. */
export function OfflineIndicator({ className }: { className?: string }) {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <span
      role="status"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-2.5 py-1 text-xs font-medium text-foreground',
        className,
      )}
    >
      <WifiOff className="size-3.5 text-warning" aria-hidden />
      Offline
    </span>
  );
}
