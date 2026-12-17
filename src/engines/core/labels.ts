/**
 * Display labels for the core vocabularies that engines also put into sentences (the playbook engine describes its
 * rules with them). The interface's other labels live in `config/labels.ts`, which re-exports these, so each
 * vocabulary has one set of words.
 */

import type { LiquidityPoolType, PdArrayType, StructureBreakKind } from './annotations';
import type { Bias } from './market';
import type { LiquidityClass, LiquidityTier, MarketCondition } from './taxonomy';

export const CONDITION_LABELS: Record<MarketCondition, string> = {
  bull: 'Bull market',
  bear: 'Bear market',
  sideways: 'Sideways',
  trending: 'Trending',
  volatile: 'Volatile',
  'low-volatility': 'Low volatility',
  'high-volatility': 'High volatility',
  news: 'News-driven',
  'session-open': 'Session open',
  'session-transition': 'Session transition',
  'liquidity-crisis': 'Liquidity crisis',
  expansion: 'Expansion',
  compression: 'Compression',
  'correlation-divergence': 'Correlation divergence (SMT)',
};

export const CLASS_LABELS: Record<LiquidityClass, string> = {
  sweep: 'Sweep',
  grab: 'Grab',
  reclaim: 'Reclaim',
  breakout: 'Breakout',
  hybrid: 'Hybrid',
};

export const PD_ARRAY_LABELS: Record<PdArrayType, string> = {
  fvg: 'Fair value gap',
  ifvg: 'Inverse fair value gap',
  bpr: 'Balanced price range',
  'order-block': 'Order block',
  breaker: 'Breaker',
  'mitigation-block': 'Mitigation block',
  'liquidity-void': 'Liquidity void',
  'volume-imbalance': 'Volume imbalance',
  ndog: 'New day opening gap',
  nwog: 'New week opening gap',
  'rejection-block': 'Rejection block',
  'propulsion-block': 'Propulsion block',
};

export const BIAS_LABELS: Record<Bias, string> = { bullish: 'Bullish', bearish: 'Bearish', neutral: 'Neutral' };

export const POOL_TYPE_LABELS: Record<LiquidityPoolType, string> = {
  'swing-high': 'Swing high',
  'swing-low': 'Swing low',
  'equal-highs': 'Equal highs',
  'equal-lows': 'Equal lows',
  'double-top': 'Double top',
  'double-bottom': 'Double bottom',
  'session-high': 'Session high',
  'session-low': 'Session low',
  'previous-day-high': 'Previous day’s high',
  'previous-day-low': 'Previous day’s low',
  'previous-week-high': 'Previous week’s high',
  'previous-week-low': 'Previous week’s low',
  'previous-month-high': 'Previous month’s high',
  'previous-month-low': 'Previous month’s low',
  'range-high': 'Range high',
  'range-low': 'Range low',
  'opening-range-high': 'Opening range high',
  'opening-range-low': 'Opening range low',
  trendline: 'Trendline',
  'channel-upper': 'Channel top',
  'channel-lower': 'Channel bottom',
  'round-number': 'Round number',
  'candle-high': 'Range candle’s high',
  'candle-low': 'Range candle’s low',
  neckline: 'Neckline',
};

export const LIQUIDITY_TIER_LABELS: Record<LiquidityTier, string> = { internal: 'Internal', external: 'External' };

export const BREAK_KIND_LABELS: Record<StructureBreakKind, string> = {
  bos: 'Break of structure',
  choch: 'Change of character',
  mss: 'Market structure shift',
};
