/** Prop contracts for shared components and Motion presets. */

import type { ReactNode } from 'react';
import type { IconName } from '@/config/icons';

export interface EmptyStateProps {
  icon: IconName;
  title: string;
  description: string;
  action: { label: string; href: string } | null;
}

export interface ErrorPanelProps {
  title: string;
  message: string;
  onRetry: (() => void) | null;
  /** The retry button's text ("Try again" by default). */
  retryLabel?: string;
}

export interface StatTileProps {
  label: string;
  value: string;
  /** e.g. "n = 42" or a trend; small counts are shown, never hidden. */
  caption: string | null;
  tone: 'neutral' | 'positive' | 'negative';
}

export interface ConfirmDialogProps {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive: boolean;
  /** Text the user must type for irreversible actions, e.g. "RESET". */
  requireTyping: string | null;
  onConfirm: () => void | Promise<void>;
}

export const MOTION_PRESETS = ['page', 'panel-slide', 'reveal', 'number-tick', 'fade'] as const;
export type MotionPreset = (typeof MOTION_PRESETS)[number];
