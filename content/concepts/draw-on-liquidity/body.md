## Definition

The **draw on liquidity (DOL)** is the pool price is moving toward: an old high or low, equal levels, a session
extreme or an unfilled higher-timeframe gap. It answers the first question of every analysis: where is price going?
Setups that point at the draw are taken; setups against it are skipped or traded only to the nearest pool.

## Institutional intent

Delivery has a destination. Once the opposite pool has been run, the algorithm moves price to the liquidity it is
drawn to, pausing only at arrays along the way. Knowing the draw tells you which side's pools are fuel and which are
targets.

## Formation

1. On the higher timeframe, mark the untaken pools above and below and the unfilled gaps.
2. The draw is the pool the current delivery points at, usually the nearest one in the direction of the last
   displacement.
3. A run of the opposite pool confirms which way the draw lies.

## Confirmation

A run against the draw is followed by a shift toward it, and breaks of structure point at it.

## Invalidation

The opposite pool is run and accepted, or the draw is reached and price shows no further intent.

## Entry

After a run against the draw, in the gap or order block of the shift toward it.

## Stop

Beyond the run against the draw.

## Targets

The draw itself, with partials at arrays on the way.

## Management

Do not hold beyond the draw without a new reason: once it is taken, reassess.

## Key points

- Decide the draw first; everything else follows from it.
- The nearest untaken pool in the direction of displacement is usually the draw.
- A draw that has been taken is no longer a draw.

## Misconceptions

- "The draw is always the daily high or low." It is the nearest relevant pool on the timeframe you trade.
- "With the draw, any entry works." Entries still need a run and a shift.
