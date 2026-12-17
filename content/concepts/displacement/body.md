## Definition

**Displacement** is one to five consecutive candles with **large bodies** that move price decisively in one direction
and leave **fair value gaps**. Rulebook `detection.displacement`: bodies of at least **1.2 ATR** across the leg, with
closes in the **outer quarter** of the candles' ranges. In the house classification, the event that displacement
carries through a level is a **breakout**.

## Institutional intent

Size that must be filled quickly cannot wait for counterparties to arrive. It takes the liquidity that is resting and
moves price through levels, leaving an imbalance: prices that traded in one direction only and that the market tends to
revisit later.

## Formation

- A base: a consolidation, a sweep or a retest.
- One to five large-bodied candles in one direction.
- Gaps between the first candle's wick and the third candle's wick.

## Confirmation

1. Large bodies in ATR terms, closing near their extremes.
2. At least one fair value gap left behind.
3. A swing closed through, or a level broken.

## Invalidation

A close back through the origin of the displacement.

## Entry

On the retrace into the nearest fair value gap, or into the order block at the origin.

## Stop

Beyond the origin of the leg, on the far side of the order block.

## Targets

The next pool in the direction of the displacement; a measured move of the leg in strong conditions.

## Management

If the first gap fails, the next one is the last chance; beyond the origin, exit.

## Key points

- Large bodies, small wicks, gaps left behind.
- Displacement confirms breaks and shifts.
- Its gaps and its origin are where the entries are.

## Misconceptions

- "A big candle is displacement." Without gaps and closes near the extremes it is just volatility.
- "Chase the displacement." The entry is the retrace into what it leaves behind.
