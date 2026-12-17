## Definition

The **silver bullet** is a time-based entry model. Inside a one-hour window, usually **10:00 to 11:00 New York time**,
price **sweeps** a nearby pool and leaves a **fair value gap**. The first gap of that hour is the entry, and the target
is the next pool in its direction. Time is the filter: the same pattern outside the window is a different trade.

## Institutional intent

After the opening hour, the algorithm seeks the next pool. The silver bullet window is when that delivery tends to
start; a sweep inside it shows which side has been used and the gap shows where the move is heading.

## Formation

1. The morning session leaves a draw and pools on both sides.
2. Inside the window, one nearby pool is swept.
3. The move away from it leaves a fair value gap.

## Confirmation

The gap forms inside the window and price returns to it before 11:00.

## Invalidation

A body closing through the gap, or no return before the window ends.

## Entry

A limit at the edge of the gap nearest to price.

## Stop

Below the sweep's low.

## Targets

The next pool, usually the morning high (low, for shorts).

## Management

Close at the target or by the end of the hour if price has not moved; the model is about one delivery, not a trend.

## Key points

- Time first: no window, no silver bullet.
- The first gap after the sweep is the one that counts.
- Targets are near; the reward comes from the small stop.

## Misconceptions

- "Any gap between 10 and 11." It must follow a sweep and point toward a pool.
- "Hold for the day's move." The model targets the next pool only.
