/**
 * Numeric unit aliases. They are plain numbers; the alias states the unit.
 */

/** A price on the instrument's scale. */
export type Price = number;

/** A distance expressed as a multiple of ATR(14) on the reference timeframe. */
export type AtrMultiple = number;

/** A distance in instrument ticks. */
export type Ticks = number;

/** A value from 0 to 1. */
export type Fraction = number;

/** A value from 0 to 100. */
export type Percent = number;

/** A probability from 0 to 1. */
export type Probability = number;

/** Profit or loss in units of the initial risk (1R = the distance to the stop). */
export type RMultiple = number;

/** ISO 4217 currency code, e.g. "USD". */
export type CurrencyCode = string;

/** Closed numeric range [min, max]. */
export type NumericRange = [min: number, max: number];

/** Authored Markdown text (may contain content directives). */
export type Markdown = string;

/** Difficulty on a 1–5 scale. */
export type Difficulty = 1 | 2 | 3 | 4 | 5;
