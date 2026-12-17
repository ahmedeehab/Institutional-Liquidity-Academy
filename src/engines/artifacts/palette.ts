/**
 * Print colours of the artifacts: one palette for every format (PDF, HTML, the in-app preview), on white paper.
 * Colours are named by role; the accent is the one choice the learner makes.
 */

import type { Accent, FigureTone, Tone } from './types';

export const COLOR_ROLES = [
  'text',
  'muted',
  'faint',
  'rule',
  'grid',
  'paper',
  'shade',
  'accent',
  'accentSoft',
  'bull',
  'bear',
  'bullSoft',
  'bearSoft',
  'neutral',
  'neutralSoft',
  'band',
  'note',
  'noteSoft',
  'tip',
  'tipSoft',
  'warning',
  'warningSoft',
  'risk',
  'riskSoft',
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

const ACCENTS: Record<Accent, { accent: string; soft: string }> = {
  indigo: { accent: '#4338ca', soft: '#eef2ff' },
  teal: { accent: '#0f766e', soft: '#ecfdf5' },
  amber: { accent: '#b45309', soft: '#fffbeb' },
  crimson: { accent: '#be123c', soft: '#fff1f2' },
  ink: { accent: '#1f2937', soft: '#f3f4f6' },
};

const BASE: Omit<Record<ColorRole, string>, 'accent' | 'accentSoft'> = {
  text: '#1f2328',
  muted: '#57606a',
  faint: '#8c959f',
  rule: '#d0d7de',
  grid: '#e5e7eb',
  paper: '#ffffff',
  shade: '#f6f8fa',
  bull: '#15803d',
  bear: '#b91c1c',
  bullSoft: '#dcfce7',
  bearSoft: '#fee2e2',
  neutral: '#475569',
  neutralSoft: '#e2e8f0',
  band: '#f1f5f9',
  note: '#1d4ed8',
  noteSoft: '#eff6ff',
  tip: '#15803d',
  tipSoft: '#f0fdf4',
  warning: '#b45309',
  warningSoft: '#fffbeb',
  risk: '#b91c1c',
  riskSoft: '#fef2f2',
};

export type Palette = Record<ColorRole, string>;

export function palette(accent: Accent): Palette {
  const choice = ACCENTS[accent];
  return { ...BASE, accent: choice.accent, accentSoft: choice.soft };
}

export const ACCENT_LABELS: Record<Accent, string> = {
  indigo: 'Indigo',
  teal: 'Teal',
  amber: 'Amber',
  crimson: 'Crimson',
  ink: 'Ink (best for black and white printing)',
};

/** The strong and soft colours of a callout or stat tone. */
export function toneColors(tone: Tone): { strong: ColorRole; soft: ColorRole } {
  switch (tone) {
    case 'note':
      return { strong: 'note', soft: 'noteSoft' };
    case 'tip':
    case 'success':
    case 'bull':
      return { strong: 'tip', soft: 'tipSoft' };
    case 'warning':
      return { strong: 'warning', soft: 'warningSoft' };
    case 'risk':
    case 'bear':
      return { strong: 'risk', soft: 'riskSoft' };
    case 'neutral':
      return { strong: 'neutral', soft: 'shade' };
  }
}

export function figureToneColors(tone: FigureTone): { strong: ColorRole; soft: ColorRole } {
  switch (tone) {
    case 'bull':
      return { strong: 'bull', soft: 'bullSoft' };
    case 'bear':
      return { strong: 'bear', soft: 'bearSoft' };
    case 'accent':
      return { strong: 'accent', soft: 'accentSoft' };
    case 'muted':
      return { strong: 'faint', soft: 'band' };
    case 'neutral':
      return { strong: 'neutral', soft: 'neutralSoft' };
  }
}

/** "#rrggbb" to 0–1 channels. */
export function rgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 0xff) / 255, ((value >> 8) & 0xff) / 255, (value & 0xff) / 255];
}
