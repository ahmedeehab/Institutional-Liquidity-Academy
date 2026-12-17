## Definition

A **change in state of delivery (CISD)** is the first candle body that closes beyond the **opening price of the series
of candles** that delivered the last leg, right after a pool is run. If down-close candles took the low, the CISD is
the first close above the open of the first of those down candles. It shows that delivery has flipped, earlier than a
:concept[market structure shift]{id=market-structure-shift}, because no swing has to break.

## Institutional intent

A leg is delivered by a run of same-coloured candles. When, right after a pool is taken, a body closes back beyond the
price where that run began, the algorithm has stopped delivering one way and started delivering the other.

## Formation

1. A series of candles delivers price into a pool and runs it.
2. Mark the opening price of the first candle of that series.
3. A candle body closes beyond that opening price.

## Confirmation

The CISD candle has displacement and the retrace holds above (or below) the opening price it closed beyond.

## Invalidation

A close beyond the extreme of the run.

## Entry

On the retrace into the gap or into the body of the CISD candle.

## Stop

Beyond the extreme of the run.

## Targets

The next pool in the direction of the CISD.

## Management

If a market structure shift follows, trail the stop behind its swing; if not by the next window, reduce.

## Key points

- CISD reads candles, not swings: it is the earliest structural confirmation.
- It matters only after a pool is run.
- An MSS after a CISD confirms it further.

## Misconceptions

- "Any engulfing candle is a CISD." It must close beyond the opening price of the whole delivery series, after a run.
- "CISD replaces the MSS." It comes first; the MSS confirms it.
