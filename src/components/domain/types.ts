/** Prop contracts for trading-domain primitives (Blueprint §5, design-system layer). */

import type {
  ExampleArchetype,
  InstrumentSpec,
  LiquidityClass,
  MarketCondition,
  Price,
  RMultiple,
  TimeframeId,
} from '@/engines/core';

export interface ClassificationBadgeProps {
  value: LiquidityClass;
  /** Detector confidence, shown as a percentage; omit for authored classes. */
  confidence?: number | null;
  ambiguous?: boolean;
  size?: 'sm' | 'md';
}

export interface TimeframeChipProps {
  timeframe: TimeframeId;
  active: boolean;
  onSelect?: (timeframe: TimeframeId) => void;
}

export interface ConditionChipProps {
  condition: MarketCondition;
}

export interface ArchetypeChipProps {
  archetype: ExampleArchetype;
}

export interface SessionChipProps {
  sessionId: string;
  label: string;
}

export interface PriceTextProps {
  value: Price;
  instrument: Pick<InstrumentSpec, 'pricePrecision' | 'tickSize'>;
}

export interface RMultipleProps {
  value: RMultiple | null;
  showSign: boolean;
}

export interface PnLTextProps {
  value: number;
  currency: string;
}
