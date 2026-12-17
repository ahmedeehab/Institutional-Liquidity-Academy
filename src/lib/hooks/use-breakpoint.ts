'use client';

import type { Breakpoint } from '@/config/types';
import { useMediaQuery } from './use-media-query';

/** Breakpoints from Blueprint §21.1; they match Tailwind's `md` (48rem) and `lg` (64rem). */
export const BREAKPOINT_QUERIES = {
  tablet: '(min-width: 48rem)',
  desktop: '(min-width: 64rem)',
} as const;

/**
 * The current layout breakpoint. Layout itself is done with CSS; use this only where behaviour
 * differs (for example, a sheet on mobile and a popover on desktop).
 */
export function useBreakpoint(): Breakpoint {
  const tablet = useMediaQuery(BREAKPOINT_QUERIES.tablet, true);
  const desktop = useMediaQuery(BREAKPOINT_QUERIES.desktop, true);
  if (desktop) return 'desktop';
  return tablet ? 'tablet' : 'mobile';
}

/** Coarse pointer (touch): bigger targets and tap-to-place drawing (Blueprint §21.2). */
export function useCoarsePointer(): boolean {
  return useMediaQuery('(pointer: coarse)', false);
}
