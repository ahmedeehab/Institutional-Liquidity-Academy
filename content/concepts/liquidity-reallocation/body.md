## Definition

**Liquidity reallocation** is the moment the draw changes sides. Price breaks toward one pool, closes beyond it for a
candle or three, then reclaims the level and closes back inside. The delivery that was heading one way is reallocated
toward the opposite pool, which now also holds the stops of everyone the failed break trapped.

## Institutional intent

A breakdown attracts sellers and sell-stop entries. When it fails, those traders hold losing positions with stops
above price. The algorithm reallocates the delivery to that side: the original pool has been used, the new pool is
larger, and the trapped positions add fuel as they exit.

## Formation

1. Two pools are visible: one being approached and one on the other side.
2. Price breaks the first with closes beyond it.
3. Within a few candles, a strong body closes back inside: the reclaim.

## Confirmation

The reclaim leaves an order block or a gap and the next swing breaks toward the opposite pool.

## Invalidation

The retest from the far side holds and price closes beyond the level again.

## Entry

In the order block or gap of the reclaim leg.

## Stop

Beyond the extreme of the failed break.

## Targets

The opposite pool, the new draw.

## Management

Take part at equilibrium of the range between the two pools; hold the rest for the opposite pool.

## Key points

- A reclaim is a reallocation only when there is a pool on the other side to go to.
- The trapped traders' stops add to the new draw.
- Speed of the reclaim matters: the faster, the stronger.

## Misconceptions

- "A reclaim is just a deeper sweep." A sweep never closes beyond; a reclaim does, and traps more.
- "The original draw is still valid." Once reclaimed, the delivery points the other way.
