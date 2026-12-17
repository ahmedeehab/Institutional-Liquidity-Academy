/** Numbers that carry trading meaning: prices at tick precision, R multiples and P&L with sign and colour. */

import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { Direction } from '@/engines/core';
import { formatPnl, formatPrice, formatR } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { PnLTextProps, PriceTextProps, RMultipleProps } from './types';

function tone(value: number | null) {
  if (value === null || value === 0) return 'text-foreground';
  return value > 0 ? 'text-bull' : 'text-bear';
}

export function PriceText({ value, instrument, className }: PriceTextProps & { className?: string }) {
  return (
    <span className={cn('numeric', className)}>
      {formatPrice(value, { precision: instrument.pricePrecision, tickSize: instrument.tickSize })}
    </span>
  );
}

export function RMultiple({ value, showSign, className }: RMultipleProps & { className?: string }) {
  return <span className={cn('numeric font-medium', tone(value), className)}>{formatR(value, showSign)}</span>;
}

export function PnLText({ value, currency, className }: PnLTextProps & { className?: string }) {
  return <span className={cn('numeric font-medium', tone(value), className)}>{formatPnl(value, currency)}</span>;
}

/** Long or short, with a text label for screen readers. */
export function DirectionIcon({ direction, className }: { direction: Direction; className?: string }) {
  const Icon = direction === 'long' ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center', direction === 'long' ? 'text-bull' : 'text-bear', className)}>
      <Icon className="size-4" aria-hidden />
      <span className="sr-only">{direction === 'long' ? 'Long' : 'Short'}</span>
    </span>
  );
}
