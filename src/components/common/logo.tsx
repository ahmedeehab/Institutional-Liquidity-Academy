import { cn } from '@/lib/cn';

/**
 * The academy mark (same design as the app icon, scripts/pwa/generate-icons.ts): a dashed liquidity
 * level, two candles building equal highs, and a third whose wick sweeps the level and reverses.
 * Colours come from theme tokens, so the mark follows light and dark themes.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('size-8', className)} aria-hidden focusable="false">
      <rect width="512" height="512" rx="112" className="fill-primary/12" />
      <path d="M72 170H440" className="stroke-primary" strokeWidth="18" strokeLinecap="round" strokeDasharray="34 30" />
      <path
        d="M136 170V250M136 360V400M232 170V220M232 330V372"
        className="stroke-bull"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <rect x="104" y="250" width="64" height="110" rx="10" className="fill-bull" />
      <rect x="200" y="220" width="64" height="110" rx="10" className="fill-bull" />
      <path d="M352 96V200M352 380V420" className="stroke-bear" strokeWidth="16" strokeLinecap="round" />
      <rect x="312" y="200" width="80" height="180" rx="12" className="fill-bear" />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <LogoMark className="size-8 shrink-0" />
      {!compact && (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-sm font-semibold tracking-tight">Institutional Liquidity</span>
          <span className="truncate text-xs text-muted-foreground">Academy</span>
        </span>
      )}
    </span>
  );
}
