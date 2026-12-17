'use client';

/**
 * Motion presets (Blueprint §5, §22.2): LazyMotion with the small DOM feature set, transform and
 * opacity only, and the user's reduced-motion preference applied everywhere.
 */

import { LazyMotion, MotionConfig, m, type Variants } from 'motion/react';
import type { ComponentProps, ReactNode } from 'react';
import { useUiStore } from '@/stores/ui-store';
import type { MotionPreset } from './types';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const MOTION_VARIANTS: Record<MotionPreset, Variants> = {
  page: {
    hidden: { opacity: 0, y: 6 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } },
  },
  'panel-slide': {
    hidden: { opacity: 0, x: 16 },
    visible: { opacity: 1, x: 0, transition: { duration: 0.24, ease: EASE_OUT } },
  },
  reveal: {
    hidden: { opacity: 0, scale: 0.98 },
    visible: { opacity: 1, scale: 1, transition: { duration: 0.18, ease: EASE_OUT } },
  },
  'number-tick': {
    hidden: { opacity: 0, y: '40%' },
    visible: { opacity: 1, y: 0, transition: { duration: 0.16, ease: EASE_OUT } },
  },
  fade: {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.15 } },
  },
};

const REDUCED: Record<'system' | 'reduce' | 'full', 'user' | 'always' | 'never'> = {
  system: 'user',
  reduce: 'always',
  full: 'never',
};

/** Animation features load in their own chunk after the first render (Blueprint §22.2). */
const loadFeatures = () => import('./motion-features').then((module) => module.default);

export function MotionProvider({ children }: { children: ReactNode }) {
  const preference = useUiStore((state) => state.reducedMotionOverride);
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion={REDUCED[preference]}>{children}</MotionConfig>
    </LazyMotion>
  );
}

/** Animates its children in with one of the presets when it mounts. */
export function MotionIn({
  preset = 'page',
  ...props
}: Omit<ComponentProps<typeof m.div>, 'variants' | 'initial' | 'animate'> & { preset?: MotionPreset }) {
  return <m.div variants={MOTION_VARIANTS[preset]} initial="hidden" animate="visible" {...props} />;
}
