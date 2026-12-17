/**
 * Display formatting. The interface is English, so formatting uses one fixed locale: the same
 * value always renders the same way on the server, in every browser and in tests.
 */

import {
  formatR as rText,
  type CurrencyCode,
  type Percent,
  type Probability,
  type RMultiple,
  type UtcMs,
} from '@/engines/core';
import { decimalsOf } from './math';

export const DISPLAY_LOCALE = 'en-US';

const numberFormats = new Map<string, Intl.NumberFormat>();

function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = JSON.stringify(options);
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(DISPLAY_LOCALE, options);
    numberFormats.set(key, format);
  }
  return format;
}

const DASH = '—';

function finite(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (!finite(value)) return DASH;
  return numberFormat({ minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

/** 12_400 → "12.4K". */
export function formatCompactNumber(value: number | null | undefined): string {
  if (!finite(value)) return DASH;
  return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** A percent stored as 0–100: 45.25 → "45.3%". */
export function formatPercent(value: Percent | null | undefined, decimals = 1): string {
  if (!finite(value)) return DASH;
  return numberFormat({ style: 'percent', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(
    value / 100,
  );
}

/** A probability stored as 0–1: 0.452 → "45%". */
export function formatProbability(value: Probability | null | undefined, decimals = 0): string {
  if (!finite(value)) return DASH;
  return numberFormat({ style: 'percent', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(
    value,
  );
}

export interface PriceFormat {
  /** Decimal places; derived from the tick size when omitted. */
  precision?: number;
  tickSize?: number;
}

/** Prices keep the instrument's precision: 1.0834 with precision 5 → "1.08340". */
export function formatPrice(value: number | null | undefined, format: PriceFormat = {}): string {
  if (!finite(value)) return DASH;
  const decimals = format.precision ?? (format.tickSize ? decimalsOf(format.tickSize) : 2);
  return numberFormat({ minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

/**
 * R multiples in the house style the engines' texts use too (`engines/core/format`): 1.5 → "+1.50 R",
 * -0.8 → "−0.80 R", 0 → "0.00 R"; without the sign, 1.5 → "1.50 R".
 */
export function formatR(value: RMultiple | null | undefined, showSign = true, decimals = 2): string {
  if (!finite(value)) return DASH;
  const text = rText(value, decimals);
  return showSign || value < 0 ? text : text.replace('+', '');
}

export function formatCurrency(
  value: number | null | undefined,
  currency: CurrencyCode = 'USD',
  options: { decimals?: number; showSign?: boolean } = {},
): string {
  if (!finite(value)) return DASH;
  const decimals = options.decimals ?? 2;
  return numberFormat({
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    signDisplay: options.showSign ? 'exceptZero' : 'auto',
  })
    .format(value)
    .replace('-', '−');
}

/** Profit and loss always carries its sign. */
export function formatPnl(value: number | null | undefined, currency: CurrencyCode = 'USD'): string {
  return formatCurrency(value, currency, { showSign: true });
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** 1_234_567 → "1.2 MB" (decimal units, as storage quotas are reported). */
export function formatBytes(bytes: number | null | undefined): string {
  if (!finite(bytes) || bytes < 0) return DASH;
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < BYTE_UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${formatNumber(value, unit === 0 || value >= 100 ? 0 : 1)} ${BYTE_UNITS[unit]}`;
}

/** 3_725_000 → "1h 02m"; 200_000 → "3m 20s"; 850 → "850 ms". */
export function formatDuration(ms: number | null | undefined): string {
  if (!finite(ms) || ms < 0) return DASH;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const totalSeconds = Math.round(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600 * 1000],
  ['month', 30 * 24 * 3600 * 1000],
  ['week', 7 * 24 * 3600 * 1000],
  ['day', 24 * 3600 * 1000],
  ['hour', 3600 * 1000],
  ['minute', 60 * 1000],
];

const relativeFormat = new Intl.RelativeTimeFormat(DISPLAY_LOCALE, { numeric: 'auto' });

/** "just now", "5 minutes ago", "yesterday", "in 2 days". */
export function formatRelativeTime(time: UtcMs | null | undefined, now: UtcMs = Date.now()): string {
  if (!finite(time)) return DASH;
  const delta = time - now;
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(delta) >= size) return relativeFormat.format(Math.round(delta / size), unit);
  }
  return 'just now';
}
