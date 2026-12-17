'use client';

import { CONDITION_LABELS } from '@/config/labels';
import { MARKET_CONDITIONS, type MarketCondition } from '@/engines/core';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

/** One market condition, or "any" (each market or round draws its own), as the lab and the simulator offer it. */
export function MarketConditionSelect({
  id,
  value,
  onValueChange,
  anyLabel = 'Any',
}: {
  /** The trigger's id, for its label. */
  id: string;
  value: MarketCondition | 'any';
  onValueChange: (value: MarketCondition | 'any') => void;
  anyLabel?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => onValueChange(next as MarketCondition | 'any')}>
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        <SelectItem value="any">{anyLabel}</SelectItem>
        {MARKET_CONDITIONS.map((condition) => (
          <SelectItem key={condition} value={condition}>
            {CONDITION_LABELS[condition]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
