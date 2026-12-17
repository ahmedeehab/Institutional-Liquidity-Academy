## Definition

**Trendline liquidity** is the line of stops that builds beyond a trendline with three or more touches within
0.15 ATR (rulebook `detection.trendline`). Traders buy each touch of a rising line with stops just below it, so the
pool slopes with the line.

## Institutional intent

The cleaner the line, the more traders use it, and the more stops sit just beyond it. A run through the line triggers
those stops, which supplies the opposite side for a participant who wants to enter in the direction of the original
trend at a better price.

## Formation

- Three or more touches of a rising (or falling) line within 0.15 ATR.
- Each touch is bought (or sold) quickly, which makes the line look reliable.
- Often a horizontal pool or a discount array sits just beyond the line.

## Confirmation

A wick through the line with no close beyond it on the event timeframe, a quick return to the right side of the line,
then displacement in the direction of the original trend.

## Invalidation

Closes beyond the line and a retest of it from the other side, or a new low beyond the run's extreme.

## Entry

Enter with the original trend on the retrace into the displacement's gap after the run.

## Stop

Beyond the extreme of the run through the line.

## Targets

The buy-side liquidity at the trend's last high, then higher-timeframe pools.

## Management

If price returns to the line and holds, the trade is working; if it closes beyond the line again, exit.

## Key points

- Every touch adds stops; the third touch makes the pool.
- The run through the line is the event; the original trend resumes after it.
- A line run into a horizontal pool or array is the best version.

## Misconceptions

- "A trendline break means the trend is over." A wick through it is usually a run of stops.
- "Buy the fourth touch." The fourth visit is often the one that runs the stops.
