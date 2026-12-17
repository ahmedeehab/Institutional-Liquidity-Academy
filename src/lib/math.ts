/** Small numeric helpers shared by formatting, sizing and charts. */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Number of decimal places in a step such as a tick size (0.00001 → 5, 0.25 → 2). */
export function decimalsOf(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const text = step.toString();
  if (text.includes('e-')) return Number(text.split('e-')[1] ?? 0);
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
}

/**
 * Rounds a price to the nearest multiple of the tick size without floating-point drift
 * (Blueprint §7: prices are rounded to the instrument's tick on write).
 */
export function roundToTick(value: number, tickSize: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(tickSize) || tickSize <= 0) return value;
  const decimals = decimalsOf(tickSize);
  const ticks = Math.round(value / tickSize);
  return Number((ticks * tickSize).toFixed(decimals));
}

/** Rounds to a fixed number of decimals, avoiding 1.005 → 1.00 style errors. */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function sum(values: readonly number[]): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
