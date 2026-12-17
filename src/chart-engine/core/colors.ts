/**
 * Chart colours come from the same CSS variables as the UI (Blueprint §12). Canvas and Lightweight
 * Charts need sRGB, so every token is resolved through a 1×1 canvas into an rgba() string.
 */

export interface ChartColors {
  background: string;
  text: string;
  mutedText: string;
  grid: string;
  crosshair: string;
  border: string;
  up: string;
  down: string;
  buySide: string;
  sellSide: string;
  premium: string;
  discount: string;
  equilibrium: string;
  sweep: string;
  grab: string;
  reclaim: string;
  breakout: string;
  hybrid: string;
  asia: string;
  london: string;
  newYork: string;
  primary: string;
  warning: string;
}

const TOKENS: Record<keyof ChartColors, string> = {
  background: '--chart-background',
  text: '--chart-text',
  mutedText: '--muted-foreground',
  grid: '--chart-grid',
  crosshair: '--chart-crosshair',
  border: '--border',
  up: '--bull',
  down: '--bear',
  buySide: '--buy-side',
  sellSide: '--sell-side',
  premium: '--premium',
  discount: '--discount',
  equilibrium: '--equilibrium',
  sweep: '--class-sweep',
  grab: '--class-grab',
  reclaim: '--class-reclaim',
  breakout: '--class-breakout',
  hybrid: '--class-hybrid',
  asia: '--session-asia',
  london: '--session-london',
  newYork: '--session-new-york',
  primary: '--primary',
  warning: '--warning',
};

let probe: CanvasRenderingContext2D | null = null;

/** Any CSS colour (oklch, color-mix, named) → "rgba(r, g, b, a)". */
export function toRgba(color: string): string {
  probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!probe) return color;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = '#000';
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return `rgba(${r ?? 0}, ${g ?? 0}, ${b ?? 0}, ${((a ?? 255) / 255).toFixed(3)})`;
}

/** Same colour with a new alpha. Input must be an rgba() string from toRgba. */
export function withAlpha(rgba: string, alpha: number): string {
  return rgba.replace(/,\s*[\d.]+\)$/, `, ${alpha})`);
}

export function readChartColors(element: Element = document.documentElement): ChartColors {
  const style = getComputedStyle(element);
  return Object.fromEntries(
    Object.entries(TOKENS).map(([key, token]) => [key, toRgba(style.getPropertyValue(token).trim() || '#888')]),
  ) as unknown as ChartColors;
}
