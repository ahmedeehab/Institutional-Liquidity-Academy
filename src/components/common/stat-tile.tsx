import { cn } from '@/lib/cn';
import type { StatTileProps } from './types';

const TONES: Record<StatTileProps['tone'], string> = {
  neutral: 'text-foreground',
  positive: 'text-bull',
  negative: 'text-bear',
};

/** A labelled number. Captions show sample sizes beside the value, never instead of it. */
export function StatTile({ label, value, caption, tone, className }: StatTileProps & { className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1 rounded-lg border bg-card px-4 py-3', className)}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className={cn('numeric text-2xl font-semibold tracking-tight', TONES[tone])}>{value}</span>
      {caption && <span className="numeric text-xs text-muted-foreground">{caption}</span>}
    </div>
  );
}
