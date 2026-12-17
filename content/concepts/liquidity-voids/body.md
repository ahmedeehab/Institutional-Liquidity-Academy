## Definition

A **liquidity void** is a run of three or more one-directional candles with almost no overlap, less than about 15
percent under the house rule (`detection.liquidityVoid`). Almost nothing traded inside it in the other direction. Voids
usually form when a level **breaks** violently, and they are usually revisited and filled deeper than an ordinary fair
value gap.

## Institutional intent

A violent break leaves no two-sided trade behind it. Later, price returns to build that trade: the participants who
missed the move can act, and those who drove it can add or take profit. The revisit rebalances the void.

## Formation

- A level broken with closes beyond and three or more large one-directional candles.
- Minimal overlap between those candles.
- The break in the direction of the higher-timeframe draw.

## Confirmation

A return into the void, often to its midpoint or deeper, without a close through the whole void, then a close back in
the direction of the break.

## Invalidation

A close through the entire void, which reverses the break.

## Entry

Inside the void after the return, on the close back in the break's direction; the midpoint is the reference.

## Stop

Beyond the void's far edge.

## Targets

The extreme of the break, then the next pool.

## Management

Voids can be filled in stages; scale in only after the first close back in the break's direction.

## Key points

- Voids are thin zones left by violent breaks.
- They are revisited more deeply than gaps.
- The far edge of the void is the invalidation.

## Misconceptions

- "A void is the same as a gap." A void spans several candles and is usually filled more deeply.
- "Voids always fill immediately." In expansion they can stay open for a long time.
