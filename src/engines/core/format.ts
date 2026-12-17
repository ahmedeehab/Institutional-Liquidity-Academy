/**
 * The house style for the numbers engines write into text (narratives, round summaries, debriefs and journal drafts),
 * which the interface's formatters (`lib/format`) follow too: a price at its instrument's precision, and R multiples
 * signed, with a true minus and a space before the R.
 */

import type { Price, RMultiple } from './units';

/** 1.0834 at precision 5 → "1.08340" (no grouping: the text is also what a price field holds). */
export function formatPrice(value: Price, precision: number): string {
  return value.toFixed(precision);
}

/** 1.5 → "+1.50 R", −0.8 → "−0.80 R", 0 → "0.00 R". */
export function formatR(value: RMultiple, digits = 2): string {
  if (Math.abs(value) < 0.5 * 10 ** -digits) return `${(0).toFixed(digits)} R`;
  return `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(digits)} R`;
}
